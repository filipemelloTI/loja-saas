-- Entrada e saída de estoque. São o único caminho para mudar quantidade, custo
-- médio e situação final do aparelho, e gravam o movimento (com custo) junto.
-- Só o Dono usa nesta fase; venda e peça da OS entram pelas fases seguintes.

create function public.exigir_dono_estoque()
returns uuid language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_loja uuid := public.minha_loja();
begin
  if v_loja is null or not public.loja_liberada(v_loja) or public.em_suporte()
     or public.meu_perfil() is distinct from 'dono' then
    raise exception 'Só o Dono registra entrada e saída de estoque.' using errcode = 'P0001';
  end if;
  return v_loja;
end;
$$;
revoke all on function public.exigir_dono_estoque() from public, anon, authenticated, service_role;

create function public.registrar_entrada(
  p_motivo text, p_fornecedor uuid, p_data date, p_forma text, p_observacao text, p_itens jsonb)
returns uuid
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_loja uuid := public.exigir_dono_estoque();
  v_compra uuid;
  v_linha jsonb;
  v_item public.estoque_itens;
  v_medio numeric;
  v_qtd int;
  v_custo numeric;
  v_nome text;
  v_aparelho uuid;
  v_mov uuid;
  v_total numeric := 0;
  v_obs text := nullif(trim(p_observacao), '');
begin
  if p_motivo not in ('compra', 'inventario', 'devolucao_cliente') then
    raise exception 'Motivo de entrada inválido.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'Inclua ao menos um item na entrada.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_itens) > 50 then
    raise exception 'No máximo 50 linhas por entrada.' using errcode = 'P0001';
  end if;

  if p_motivo = 'compra' then
    if not exists (select 1 from fornecedores f where f.id = p_fornecedor and f.loja_id = v_loja) then
      raise exception 'Escolha o fornecedor da compra.' using errcode = 'P0001';
    end if;
    insert into compras (loja_id, fornecedor_id, data, forma_pagamento, observacao, total, criado_por)
    values (v_loja, p_fornecedor, coalesce(p_data, current_date), nullif(trim(p_forma), ''), v_obs, 0, auth.uid())
    returning id into v_compra;
  end if;

  for v_linha in select * from jsonb_array_elements(p_itens) loop
    v_custo := nullif(v_linha ->> 'custo', '')::numeric;
    if v_custo is not null and v_custo < 0 then
      raise exception 'Custo não pode ser negativo.' using errcode = 'P0001';
    end if;
    if p_motivo <> 'devolucao_cliente' and v_custo is null then
      raise exception 'Informe o custo de cada item.' using errcode = 'P0001';
    end if;

    if v_linha ->> 'tipo' = 'item' then
      v_qtd := (v_linha ->> 'quantidade')::int;
      if v_qtd is null or v_qtd <= 0 then
        raise exception 'Quantidade precisa ser maior que zero.' using errcode = 'P0001';
      end if;

      if v_linha ->> 'item_id' is not null then
        select * into v_item from estoque_itens i
          where i.id = (v_linha ->> 'item_id')::uuid and i.loja_id = v_loja for update;
        if v_item.id is null then
          raise exception 'Item não encontrado.' using errcode = 'P0001';
        end if;
      else
        v_nome := nullif(trim(v_linha ->> 'nome'), '');
        if v_nome is null then
          raise exception 'Dê um nome ao item novo.' using errcode = 'P0001';
        end if;
        select * into v_item from estoque_itens i
          where i.loja_id = v_loja and lower(trim(i.nome)) = lower(v_nome) for update;
        if v_item.id is null then
          insert into estoque_itens (loja_id, tipo, nome)
          values (v_loja, coalesce(nullif(v_linha ->> 'tipo_item', ''), 'peca'), v_nome)
          returning * into v_item;
        end if;
      end if;

      select c.custo_medio into v_medio from estoque_itens_custo c where c.item_id = v_item.id;
      v_medio := coalesce(v_medio, 0);
      if v_custo is null then
        v_custo := v_medio;
      else
        v_medio := round((v_item.quantidade * v_medio + v_qtd * v_custo) / (v_item.quantidade + v_qtd), 2);
      end if;

      update estoque_itens set quantidade = quantidade + v_qtd, ativo = true where id = v_item.id;
      insert into estoque_itens_custo (item_id, loja_id, custo_medio) values (v_item.id, v_loja, v_medio)
        on conflict (item_id) do update set custo_medio = excluded.custo_medio;

      insert into estoque_movimentos (loja_id, item_id, direcao, motivo, quantidade, compra_id, observacao, criado_por)
      values (v_loja, v_item.id, 'entrada', p_motivo, v_qtd, v_compra, v_obs, auth.uid())
      returning id into v_mov;
      insert into estoque_movimentos_custo (movimento_id, loja_id, custo_unitario) values (v_mov, v_loja, v_custo);
      v_total := v_total + v_qtd * v_custo;

    elsif v_linha ->> 'tipo' = 'aparelho' then
      if v_custo is null then
        raise exception 'Informe o custo do aparelho.' using errcode = 'P0001';
      end if;
      if exists (select 1 from aparelhos a where a.loja_id = v_loja
                 and a.imei = nullif(trim(v_linha ->> 'imei'), '')
                 and a.situacao in ('em_preparacao', 'disponivel', 'reservado')) then
        raise exception 'Já existe um aparelho com o IMEI % no estoque.', trim(v_linha ->> 'imei') using errcode = 'P0001';
      end if;
      insert into aparelhos (loja_id, marca, modelo, cor, armazenamento, condicao, bateria, imei, preco_venda, situacao, observacao)
      values (v_loja, trim(v_linha ->> 'marca'), trim(v_linha ->> 'modelo'),
              nullif(trim(v_linha ->> 'cor'), ''), nullif(trim(v_linha ->> 'armazenamento'), ''),
              coalesce(nullif(v_linha ->> 'condicao', ''), 'seminovo'),
              nullif(v_linha ->> 'bateria', '')::int, nullif(trim(v_linha ->> 'imei'), ''),
              nullif(v_linha ->> 'preco_venda', '')::numeric,
              coalesce(nullif(v_linha ->> 'situacao', ''), 'disponivel'), v_obs)
      returning id into v_aparelho;
      insert into aparelhos_custo (aparelho_id, loja_id, custo) values (v_aparelho, v_loja, v_custo);

      insert into estoque_movimentos (loja_id, aparelho_id, direcao, motivo, quantidade, compra_id, observacao, criado_por)
      values (v_loja, v_aparelho, 'entrada', p_motivo, 1, v_compra, v_obs, auth.uid())
      returning id into v_mov;
      insert into estoque_movimentos_custo (movimento_id, loja_id, custo_unitario) values (v_mov, v_loja, v_custo);
      v_total := v_total + v_custo;
    else
      raise exception 'Linha de entrada inválida.' using errcode = 'P0001';
    end if;
  end loop;

  if v_compra is not null then
    update compras set total = v_total where id = v_compra;
  end if;
  return v_compra;
end;
$$;
revoke all on function public.registrar_entrada(text, uuid, date, text, text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.registrar_entrada(text, uuid, date, text, text, jsonb) to authenticated;

create function public.registrar_saida(
  p_item uuid, p_aparelho uuid, p_quantidade int, p_motivo text, p_observacao text)
returns void
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_loja uuid := public.exigir_dono_estoque();
  v_item public.estoque_itens;
  v_aparelho public.aparelhos;
  v_custo numeric;
  v_mov uuid;
  v_obs text := nullif(trim(p_observacao), '');
begin
  if p_motivo not in ('perda', 'devolucao_fornecedor', 'ajuste') then
    raise exception 'Motivo de saída inválido.' using errcode = 'P0001';
  end if;
  if (p_item is null) = (p_aparelho is null) then
    raise exception 'Escolha um item ou um aparelho.' using errcode = 'P0001';
  end if;

  if p_item is not null then
    if p_quantidade is null or p_quantidade <= 0 then
      raise exception 'Quantidade precisa ser maior que zero.' using errcode = 'P0001';
    end if;
    select * into v_item from estoque_itens i where i.id = p_item and i.loja_id = v_loja for update;
    if v_item.id is null then
      raise exception 'Item não encontrado.' using errcode = 'P0001';
    end if;
    if p_quantidade > v_item.quantidade then
      raise exception 'Só há % em estoque.', v_item.quantidade using errcode = 'P0001';
    end if;
    select coalesce((select c.custo_medio from estoque_itens_custo c where c.item_id = p_item), 0) into v_custo;
    update estoque_itens set quantidade = quantidade - p_quantidade where id = p_item;
    insert into estoque_movimentos (loja_id, item_id, direcao, motivo, quantidade, observacao, criado_por)
    values (v_loja, p_item, 'saida', p_motivo, p_quantidade, v_obs, auth.uid())
    returning id into v_mov;
  else
    select * into v_aparelho from aparelhos a where a.id = p_aparelho and a.loja_id = v_loja for update;
    if v_aparelho.id is null then
      raise exception 'Aparelho não encontrado.' using errcode = 'P0001';
    end if;
    if v_aparelho.situacao not in ('em_preparacao', 'disponivel', 'reservado') then
      raise exception 'Este aparelho já saiu do estoque.' using errcode = 'P0001';
    end if;
    select coalesce((select c.custo from aparelhos_custo c where c.aparelho_id = p_aparelho), 0) into v_custo;
    update aparelhos set situacao = 'baixado' where id = p_aparelho;
    insert into estoque_movimentos (loja_id, aparelho_id, direcao, motivo, quantidade, observacao, criado_por)
    values (v_loja, p_aparelho, 'saida', p_motivo, 1, v_obs, auth.uid())
    returning id into v_mov;
  end if;
  insert into estoque_movimentos_custo (movimento_id, loja_id, custo_unitario) values (v_mov, v_loja, v_custo);
end;
$$;
revoke all on function public.registrar_saida(uuid, uuid, int, text, text) from public, anon, authenticated, service_role;
grant execute on function public.registrar_saida(uuid, uuid, int, text, text) to authenticated;
