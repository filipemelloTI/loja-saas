-- Vendas Fase B (spec §10.2): aparelho do cliente como parte do pagamento
-- (troca), com termo de recebimento, e cancelamento de venda pelo Dono.

alter table public.vendas
  add column status text not null default 'concluida' check (status in ('concluida', 'cancelada')),
  add column cancelada_em timestamptz,
  add column motivo_cancelamento text;

create table public.venda_trocas (
  venda_id uuid primary key,
  loja_id uuid not null references public.lojas (id),
  aparelho_id uuid not null,
  valor numeric(10,2) not null check (valor > 0),
  estado text,
  foreign key (venda_id, loja_id) references public.vendas (id, loja_id),
  foreign key (aparelho_id, loja_id) references public.aparelhos (id, loja_id)
);
alter table public.venda_trocas enable row level security;
create policy venda_trocas_leitura on public.venda_trocas for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id));

-- registrar_venda passa a aceitar a troca. A versão de 5 parâmetros sai.
drop function public.registrar_venda(uuid, jsonb, numeric, jsonb, text);

-- p_troca: {"marca","modelo","cor","armazenamento","imei","bateria","estado","situacao","preco_venda","valor"}
create function public.registrar_venda(
  p_cliente uuid, p_itens jsonb, p_desconto numeric, p_pagamentos jsonb, p_observacao text, p_troca jsonb default null)
returns uuid
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_loja uuid := public.minha_loja();
  v_perfil public.perfil := public.meu_perfil();
  v_cfg public.config_loja;
  v_membro uuid;
  v_venda uuid;
  v_numero int;
  v_linha jsonb;
  v_ap public.aparelhos;
  v_item public.estoque_itens;
  v_qtd int;
  v_preco numeric;
  v_custo numeric;
  v_vi uuid;
  v_mov uuid;
  v_subtotal numeric := 0;
  v_desconto numeric := coalesce(p_desconto, 0);
  v_total numeric;
  v_pago numeric := 0;
  v_tem_aparelho boolean := false;
  v_troca_valor numeric;
  v_troca_ap uuid;
  v_imei text;
begin
  if v_loja is null or not public.loja_liberada(v_loja) or public.em_suporte()
     or v_perfil is null or v_perfil not in ('dono', 'atendente') then
    raise exception 'Só o Dono e o atendente registram vendas.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'Inclua ao menos um item na venda.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_itens) > 50 then
    raise exception 'No máximo 50 itens por venda.' using errcode = 'P0001';
  end if;
  if p_cliente is not null and not exists (select 1 from clientes c where c.id = p_cliente and c.loja_id = v_loja) then
    raise exception 'Cliente não encontrado.' using errcode = 'P0001';
  end if;
  select * into v_cfg from config_loja where loja_id = v_loja;
  select id into v_membro from membros where user_id = auth.uid() and loja_id = v_loja and ativo;

  update config_loja set venda_ultimo_numero = greatest(venda_ultimo_numero + 1, venda_numero_inicial)
   where loja_id = v_loja returning venda_ultimo_numero into v_numero;
  if v_numero is null then
    select coalesce(max(numero) + 1, 1) into v_numero from vendas where loja_id = v_loja;
  end if;

  insert into vendas (loja_id, numero, cliente_id, vendedor_id, subtotal, desconto, total, observacao)
  values (v_loja, v_numero, p_cliente, v_membro, 0, 0, 0, nullif(trim(p_observacao), ''))
  returning id into v_venda;

  for v_linha in select * from jsonb_array_elements(p_itens) loop
    v_preco := nullif(v_linha ->> 'preco', '')::numeric;
    if v_preco is null or v_preco < 0 then
      raise exception 'Informe o preço de cada item.' using errcode = 'P0001';
    end if;

    if v_linha ->> 'tipo' = 'aparelho' then
      v_tem_aparelho := true;
      select * into v_ap from aparelhos a
       where a.id = (v_linha ->> 'aparelho_id')::uuid and a.loja_id = v_loja for update;
      if v_ap.id is null then
        raise exception 'Aparelho não encontrado.' using errcode = 'P0001';
      end if;
      if v_ap.situacao = 'em_preparacao' then
        raise exception 'O aparelho % está em preparação e ainda não pode ser vendido.', v_ap.modelo using errcode = 'P0001';
      end if;
      if v_ap.situacao not in ('disponivel', 'reservado') then
        raise exception 'O aparelho % não está mais no estoque.', v_ap.modelo using errcode = 'P0001';
      end if;
      select coalesce((select c.custo from aparelhos_custo c where c.aparelho_id = v_ap.id), 0) into v_custo;
      update aparelhos set situacao = 'vendido' where id = v_ap.id;
      insert into venda_itens (loja_id, venda_id, aparelho_id, descricao, quantidade, preco_unitario, garantia_dias)
      values (v_loja, v_venda, v_ap.id,
              concat_ws(' · ', v_ap.marca, v_ap.modelo, v_ap.armazenamento, v_ap.cor) ||
                coalesce(' · IMEI ' || v_ap.imei, ''),
              1, v_preco,
              case when v_ap.condicao = 'novo' then coalesce(v_cfg.garantia_novo_dias, 0)
                   else coalesce(v_cfg.garantia_seminovo_dias, 0) end)
      returning id into v_vi;
      insert into estoque_movimentos (loja_id, aparelho_id, direcao, motivo, quantidade, venda_id, observacao, criado_por)
      values (v_loja, v_ap.id, 'saida', 'venda', 1, v_venda, format('Venda nº %s', v_numero), auth.uid())
      returning id into v_mov;
      v_qtd := 1;

    elsif v_linha ->> 'tipo' = 'item' then
      v_qtd := (v_linha ->> 'quantidade')::int;
      if v_qtd is null or v_qtd <= 0 then
        raise exception 'Quantidade precisa ser maior que zero.' using errcode = 'P0001';
      end if;
      select * into v_item from estoque_itens i
       where i.id = (v_linha ->> 'item_id')::uuid and i.loja_id = v_loja for update;
      if v_item.id is null then
        raise exception 'Item não encontrado.' using errcode = 'P0001';
      end if;
      if v_item.quantidade < v_qtd then
        raise exception 'Só há % de % em estoque.', v_item.quantidade, v_item.nome using errcode = 'P0001';
      end if;
      select coalesce((select c.custo_medio from estoque_itens_custo c where c.item_id = v_item.id), 0) into v_custo;
      update estoque_itens set quantidade = quantidade - v_qtd where id = v_item.id;
      insert into venda_itens (loja_id, venda_id, item_id, descricao, quantidade, preco_unitario, garantia_dias)
      values (v_loja, v_venda, v_item.id, v_item.nome, v_qtd, v_preco, coalesce(v_cfg.garantia_acessorio_dias, 0))
      returning id into v_vi;
      insert into estoque_movimentos (loja_id, item_id, direcao, motivo, quantidade, venda_id, observacao, criado_por)
      values (v_loja, v_item.id, 'saida', 'venda', v_qtd, v_venda, format('Venda nº %s', v_numero), auth.uid())
      returning id into v_mov;
    else
      raise exception 'Item de venda inválido.' using errcode = 'P0001';
    end if;

    insert into venda_itens_custo (venda_item_id, loja_id, custo_unitario) values (v_vi, v_loja, v_custo);
    insert into estoque_movimentos_custo (movimento_id, loja_id, custo_unitario) values (v_mov, v_loja, v_custo);
    v_subtotal := v_subtotal + v_qtd * v_preco;
  end loop;

  if v_tem_aparelho and p_cliente is null then
    raise exception 'Venda de aparelho precisa do cliente, por causa da garantia.' using errcode = 'P0001';
  end if;
  if v_desconto < 0 or v_desconto > v_subtotal then
    raise exception 'O desconto precisa ficar entre zero e o subtotal.' using errcode = 'P0001';
  end if;
  v_total := v_subtotal - v_desconto;

  -- Troca: o aparelho do cliente entra no estoque e o valor abate como pagamento.
  if p_troca is not null and jsonb_typeof(p_troca) = 'object' then
    if p_cliente is null then
      raise exception 'Troca precisa do cliente, por causa do termo de recebimento.' using errcode = 'P0001';
    end if;
    v_troca_valor := nullif(p_troca ->> 'valor', '')::numeric;
    if v_troca_valor is null or v_troca_valor <= 0 then
      raise exception 'Informe o valor da avaliação do aparelho da troca.' using errcode = 'P0001';
    end if;
    if v_troca_valor > v_total then
      raise exception 'O valor da troca passa do total da venda.' using errcode = 'P0001';
    end if;
    if nullif(trim(p_troca ->> 'marca'), '') is null or nullif(trim(p_troca ->> 'modelo'), '') is null then
      raise exception 'Informe marca e modelo do aparelho da troca.' using errcode = 'P0001';
    end if;
    v_imei := nullif(trim(p_troca ->> 'imei'), '');
    if v_imei is not null and exists (select 1 from aparelhos a where a.loja_id = v_loja and a.imei = v_imei
                                      and a.situacao in ('em_preparacao', 'disponivel', 'reservado')) then
      raise exception 'Já existe um aparelho com o IMEI % no estoque.', v_imei using errcode = 'P0001';
    end if;
    insert into aparelhos (loja_id, marca, modelo, cor, armazenamento, condicao, bateria, imei, preco_venda, situacao, observacao)
    values (v_loja, trim(p_troca ->> 'marca'), trim(p_troca ->> 'modelo'),
            nullif(trim(p_troca ->> 'cor'), ''), nullif(trim(p_troca ->> 'armazenamento'), ''), 'seminovo',
            nullif(p_troca ->> 'bateria', '')::int, v_imei, nullif(p_troca ->> 'preco_venda', '')::numeric,
            case when p_troca ->> 'situacao' = 'disponivel' then 'disponivel' else 'em_preparacao' end,
            format('Recebido na troca da venda nº %s', v_numero))
    returning id into v_troca_ap;
    insert into aparelhos_custo (aparelho_id, loja_id, custo) values (v_troca_ap, v_loja, v_troca_valor);
    insert into estoque_movimentos (loja_id, aparelho_id, direcao, motivo, quantidade, venda_id, observacao, criado_por)
    values (v_loja, v_troca_ap, 'entrada', 'troca', 1, v_venda, format('Troca da venda nº %s', v_numero), auth.uid())
    returning id into v_mov;
    insert into estoque_movimentos_custo (movimento_id, loja_id, custo_unitario) values (v_mov, v_loja, v_troca_valor);
    insert into venda_trocas (venda_id, loja_id, aparelho_id, valor, estado)
    values (v_venda, v_loja, v_troca_ap, v_troca_valor, nullif(trim(p_troca ->> 'estado'), ''));
    insert into venda_pagamentos (loja_id, venda_id, forma, parcelas, valor) values (v_loja, v_venda, 'troca', null, v_troca_valor);
    v_pago := v_troca_valor;
  end if;

  if jsonb_typeof(coalesce(p_pagamentos, '[]')) <> 'array' then
    raise exception 'Pagamentos inválidos.' using errcode = 'P0001';
  end if;
  for v_linha in select * from jsonb_array_elements(coalesce(p_pagamentos, '[]')) loop
    if not ((v_linha ->> 'forma') = any (coalesce(v_cfg.formas_pagamento, '{}'))) then
      raise exception 'Esta forma de pagamento não está ativa na loja.' using errcode = 'P0001';
    end if;
    insert into venda_pagamentos (loja_id, venda_id, forma, parcelas, valor)
    values (v_loja, v_venda, v_linha ->> 'forma',
            case when v_linha ->> 'forma' = 'credito' then coalesce(nullif(v_linha ->> 'parcelas', '')::int, 1) end,
            (v_linha ->> 'valor')::numeric);
    v_pago := v_pago + (v_linha ->> 'valor')::numeric;
  end loop;
  if v_pago <> v_total then
    raise exception 'Os pagamentos somam R$ %, mas o total é R$ %.',
      replace(to_char(v_pago, 'FM999999990.00'), '.', ','), replace(to_char(v_total, 'FM999999990.00'), '.', ',')
      using errcode = 'P0001';
  end if;

  update vendas set subtotal = v_subtotal, desconto = v_desconto, total = v_total where id = v_venda;
  return v_venda;
end;
$$;
revoke all on function public.registrar_venda(uuid, jsonb, numeric, jsonb, text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.registrar_venda(uuid, jsonb, numeric, jsonb, text, jsonb) to authenticated;

-- Cancelamento (só Dono): tudo volta para o estoque. --------------------------------
create function public.cancelar_venda(venda uuid, motivo text)
returns void
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_loja uuid := public.minha_loja();
  v_venda public.vendas;
  v_motivo text := nullif(trim(motivo), '');
  v_linha record;
  v_troca public.venda_trocas;
  v_mov uuid;
  v_obs text;
begin
  if v_loja is null or not public.loja_liberada(v_loja) or public.em_suporte()
     or public.meu_perfil() is distinct from 'dono' then
    raise exception 'Só o Dono cancela vendas.' using errcode = 'P0001';
  end if;
  select * into v_venda from vendas v where v.id = cancelar_venda.venda and v.loja_id = v_loja for update;
  if v_venda.id is null then
    raise exception 'Venda não encontrada.' using errcode = 'P0001';
  end if;
  if v_venda.status = 'cancelada' then
    raise exception 'Esta venda já foi cancelada.' using errcode = 'P0001';
  end if;
  if v_motivo is null then
    raise exception 'Diga o motivo do cancelamento.' using errcode = 'P0001';
  end if;
  v_obs := format('Venda nº %s cancelada', v_venda.numero);

  -- O aparelho da troca sai do estoque; se já foi vendido, não dá para desfazer.
  select * into v_troca from venda_trocas t where t.venda_id = v_venda.id;
  if v_troca.venda_id is not null then
    if (select situacao from aparelhos where id = v_troca.aparelho_id for update) not in ('em_preparacao', 'disponivel', 'reservado') then
      raise exception 'O aparelho recebido na troca já saiu do estoque. Cancele ou ajuste aquilo primeiro.' using errcode = 'P0001';
    end if;
    update aparelhos set situacao = 'baixado' where id = v_troca.aparelho_id;
    insert into estoque_movimentos (loja_id, aparelho_id, direcao, motivo, quantidade, venda_id, observacao, criado_por)
    values (v_loja, v_troca.aparelho_id, 'saida', 'ajuste', 1, v_venda.id, v_obs, auth.uid()) returning id into v_mov;
    insert into estoque_movimentos_custo (movimento_id, loja_id, custo_unitario) values (v_mov, v_loja, v_troca.valor);
  end if;

  for v_linha in
    select i.*, coalesce(c.custo_unitario, 0) as custo
      from venda_itens i left join venda_itens_custo c on c.venda_item_id = i.id
     where i.venda_id = v_venda.id
  loop
    if v_linha.aparelho_id is not null then
      update aparelhos set situacao = 'disponivel' where id = v_linha.aparelho_id;
      insert into estoque_movimentos (loja_id, aparelho_id, direcao, motivo, quantidade, venda_id, observacao, criado_por)
      values (v_loja, v_linha.aparelho_id, 'entrada', 'devolucao_cliente', 1, v_venda.id, v_obs, auth.uid()) returning id into v_mov;
    else
      update estoque_itens set quantidade = quantidade + v_linha.quantidade where id = v_linha.item_id;
      insert into estoque_movimentos (loja_id, item_id, direcao, motivo, quantidade, venda_id, observacao, criado_por)
      values (v_loja, v_linha.item_id, 'entrada', 'devolucao_cliente', v_linha.quantidade, v_venda.id, v_obs, auth.uid()) returning id into v_mov;
    end if;
    insert into estoque_movimentos_custo (movimento_id, loja_id, custo_unitario) values (v_mov, v_loja, v_linha.custo);
  end loop;

  update vendas set status = 'cancelada', cancelada_em = now(), motivo_cancelamento = v_motivo where id = v_venda.id;
end;
$$;
revoke all on function public.cancelar_venda(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.cancelar_venda(uuid, text) to authenticated;
