-- Estoque Fase B: peça da OS vinda do estoque (baixa na entrega, custo real)
-- e OS interna de conserto de um aparelho do estoque (custo soma ao aparelho).

-- Peça ligada a um item do estoque -------------------------------------------
alter table public.os_pecas add column item_id uuid;
alter table public.os_pecas add constraint os_pecas_item_fk
  foreign key (item_id, loja_id) references public.estoque_itens (id, loja_id);
create index os_pecas_item_idx on public.os_pecas (item_id);

-- O item de uma peça não muda depois de lançada (remova e lance de novo).
create function public.proteger_item_peca()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user in ('authenticated', 'anon') and new.item_id is distinct from old.item_id then
    raise exception 'Não é permitido trocar o item da peça. Remova e lance de novo.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger proteger_item_peca before update on public.os_pecas
  for each row execute function public.proteger_item_peca();

-- Custo de peça do estoque vem da baixa, nunca digitado.
create function public.proteger_custo_peca_estoque()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user in ('authenticated', 'anon')
     and exists (select 1 from os_pecas p where p.id = new.peca_id and p.item_id is not null) then
    raise exception 'O custo desta peça vem do estoque, na entrega.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger proteger_custo_peca_estoque before insert or update on public.os_pecas_custo
  for each row execute function public.proteger_custo_peca_estoque();

-- Peça do estoque não conta como "custo pendente".
create or replace function public.pecas_sem_custo(os uuid)
returns int
language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare
  v_loja uuid;
begin
  select o.loja_id into v_loja from ordens_servico o where o.id = pecas_sem_custo.os;
  if v_loja is null
     or v_loja is distinct from public.minha_loja()
     or not public.loja_liberada(v_loja) then
    return 0;
  end if;
  return (
    select count(*)::int from os_pecas p
     where p.os_id = pecas_sem_custo.os
       and p.item_id is null
       and not exists (select 1 from os_pecas_custo c where c.peca_id = p.id));
end;
$$;

-- Movimento de estoque aponta a OS de origem ----------------------------------
alter table public.estoque_movimentos add column os_id uuid;
alter table public.estoque_movimentos add constraint estoque_movimentos_os_fk
  foreign key (os_id, loja_id) references public.ordens_servico (id, loja_id);

-- Baixa das peças do estoque. Só roda dentro de entregar_os (mesma transação). --
create function public.baixar_pecas_estoque_os(p_os uuid)
returns void
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_os public.ordens_servico;
  v_grupo record;
  v_peca record;
  v_medio numeric;
  v_mov uuid;
begin
  select * into v_os from ordens_servico o where o.id = p_os;
  -- Confere o saldo de cada item (somando as peças da OS) antes de baixar qualquer um.
  for v_grupo in
    select p.item_id, sum(p.quantidade)::int as usa, i.nome, i.quantidade as ha
      from os_pecas p join estoque_itens i on i.id = p.item_id
     where p.os_id = p_os and p.item_id is not null
     group by p.item_id, i.nome, i.quantidade
  loop
    perform 1 from estoque_itens where id = v_grupo.item_id for update;
    if (select quantidade from estoque_itens where id = v_grupo.item_id) < v_grupo.usa then
      raise exception 'Falta % no estoque: há %, a OS usa %.', v_grupo.nome,
        (select quantidade from estoque_itens where id = v_grupo.item_id), v_grupo.usa using errcode = 'P0001';
    end if;
  end loop;

  for v_peca in select p.* from os_pecas p where p.os_id = p_os and p.item_id is not null loop
    select coalesce((select c.custo_medio from estoque_itens_custo c where c.item_id = v_peca.item_id), 0) into v_medio;
    update estoque_itens set quantidade = quantidade - v_peca.quantidade where id = v_peca.item_id;
    insert into estoque_movimentos (loja_id, item_id, direcao, motivo, quantidade, os_id, observacao, criado_por)
    values (v_os.loja_id, v_peca.item_id, 'saida', 'os', v_peca.quantidade, p_os,
            format('OS nº %s', v_os.numero), coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'))
    returning id into v_mov;
    insert into estoque_movimentos_custo (movimento_id, loja_id, custo_unitario) values (v_mov, v_os.loja_id, v_medio);
    insert into os_pecas_custo (peca_id, loja_id, custo_unitario) values (v_peca.id, v_os.loja_id, v_medio)
      on conflict (peca_id) do update set custo_unitario = excluded.custo_unitario;
  end loop;
end;
$$;
revoke all on function public.baixar_pecas_estoque_os(uuid) from public, anon, authenticated, service_role;

-- OS interna de conserto de um aparelho do estoque ----------------------------
alter table public.ordens_servico add column aparelho_estoque_id uuid;
alter table public.ordens_servico add constraint os_aparelho_estoque_fk
  foreign key (aparelho_estoque_id, loja_id) references public.aparelhos (id, loja_id);
alter table public.ordens_servico add constraint os_aparelho_estoque_interna
  check (aparelho_estoque_id is null or interna);
create index os_aparelho_estoque_idx on public.ordens_servico (aparelho_estoque_id);

create function public.proteger_aparelho_estoque_os()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user in ('authenticated', 'anon')
     and (case when tg_op = 'INSERT' then new.aparelho_estoque_id is not null
               else new.aparelho_estoque_id is distinct from old.aparelho_estoque_id end) then
    raise exception 'A OS de conserto do aparelho é aberta pela ficha do aparelho.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger proteger_aparelho_estoque_os before insert or update on public.ordens_servico
  for each row execute function public.proteger_aparelho_estoque_os();

create function public.abrir_os_aparelho(aparelho uuid, defeito text)
returns uuid
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_loja uuid := public.minha_loja();
  v_ap public.aparelhos;
  v_aberta int;
  v_defeito text := nullif(trim(defeito), '');
  v_nova uuid;
begin
  if v_loja is null or not public.loja_liberada(v_loja) or public.em_suporte() then
    raise exception 'Aparelho não encontrado.' using errcode = 'P0001';
  end if;
  select * into v_ap from aparelhos a where a.id = abrir_os_aparelho.aparelho and a.loja_id = v_loja for update;
  if v_ap.id is null then
    raise exception 'Aparelho não encontrado.' using errcode = 'P0001';
  end if;
  if v_ap.situacao not in ('em_preparacao', 'disponivel', 'reservado') then
    raise exception 'Este aparelho já saiu do estoque.' using errcode = 'P0001';
  end if;
  select o.numero into v_aberta from ordens_servico o
   where o.aparelho_estoque_id = v_ap.id and o.status not in ('entregue', 'devolvido') limit 1;
  if v_aberta is not null then
    raise exception 'Este aparelho já tem uma OS de conserto aberta (nº %).', v_aberta using errcode = 'P0001';
  end if;
  if v_defeito is null then
    raise exception 'Descreva o que precisa ser feito no aparelho.' using errcode = 'P0001';
  end if;

  insert into ordens_servico (loja_id, interna, aparelho_tipo, marca, modelo, cor, imei, defeito_relatado,
                              aparelho_estoque_id, observacao)
  values (v_loja, true, 'celular', v_ap.marca, v_ap.modelo, v_ap.cor, v_ap.imei, v_defeito, v_ap.id,
          'Conserto de aparelho do estoque')
  returning id into v_nova;
  update aparelhos set situacao = 'em_preparacao' where id = v_ap.id;
  return v_nova;
end;
$$;
revoke all on function public.abrir_os_aparelho(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.abrir_os_aparelho(uuid, text) to authenticated;

-- Entrega: igual à da Fase C, mais a baixa do estoque e o custo no aparelho. -----
create or replace function public.entregar_os(os uuid)
returns void
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_os public.ordens_servico;
  v_orc public.os_orcamentos;
  v_subtotal numeric(12,2);
  v_desconto numeric(12,2);
  v_total numeric(12,2);
  v_custo numeric(12,2);
  v_pct numeric(5,2) := 0;
  v_comissao numeric(12,2);
  v_pago numeric(12,2);
  v_perfil public.perfil;
  v_de_garantia boolean;
begin
  select * into v_os from ordens_servico o where o.id = entregar_os.os for update;
  if v_os.id is null
     or v_os.loja_id is distinct from public.minha_loja()
     or not public.loja_liberada(v_os.loja_id)
     or public.em_suporte() then
    raise exception 'OS não encontrada' using errcode = 'P0001';
  end if;
  if v_os.status in ('entregue', 'devolvido') then
    raise exception 'A OS já foi encerrada.' using errcode = 'P0001';
  end if;
  if v_os.status <> 'pronto' then
    raise exception 'A OS só pode ser entregue quando estiver pronta.' using errcode = 'P0001';
  end if;
  v_de_garantia := v_os.garantia_de is not null;

  select * into v_orc from os_orcamentos
   where os_id = v_os.id and status = 'aprovado';
  if v_orc.id is null and not v_os.interna and not v_de_garantia then
    raise exception 'A OS não tem orçamento aprovado.' using errcode = 'P0001';
  end if;

  -- Peças do estoque: confere saldo, baixa e grava o custo médio como custo da peça.
  perform public.baixar_pecas_estoque_os(v_os.id);

  if exists (
    select 1 from os_pecas p
     where p.os_id = v_os.id
       and not exists (select 1 from os_pecas_custo c where c.peca_id = p.id)) then
    raise exception 'O Dono precisa preencher o custo de todas as peças antes da entrega.'
      using errcode = 'P0001';
  end if;

  if v_de_garantia then
    v_total := 0;
  else
    select coalesce(sum(i.quantidade * i.preco_unitario), 0) into v_subtotal
      from os_orcamento_itens i where i.orcamento_id = v_orc.id;
    v_subtotal := v_subtotal + coalesce(
      (select sum(p.quantidade * p.preco_unitario) from os_pecas p where p.os_id = v_os.id), 0);
    v_desconto := case
      when v_orc.desconto_valor is not null then v_orc.desconto_valor
      when v_orc.desconto_percentual is not null then round(v_subtotal * v_orc.desconto_percentual / 100, 2)
      else 0 end;
    v_desconto := least(greatest(v_desconto, 0), v_subtotal);
    v_total := v_subtotal - v_desconto;
  end if;

  select coalesce(sum(p.quantidade * c.custo_unitario), 0) into v_custo
    from os_pecas p join os_pecas_custo c on c.peca_id = p.id
   where p.os_id = v_os.id;

  if v_os.tecnico_id is not null and not v_de_garantia then
    select m.perfil into v_perfil from membros m where m.id = v_os.tecnico_id;
    if v_perfil = 'dono'
       and not coalesce((select dono_gera_comissao from config_loja where loja_id = v_os.loja_id), false) then
      v_pct := 0;
    else
      v_pct := coalesce((select percentual from comissoes_membro where membro_id = v_os.tecnico_id), 0);
    end if;
  end if;
  v_comissao := greatest(round((v_total - v_custo) * v_pct / 100, 2), 0);

  select coalesce(sum(valor), 0) into v_pago from os_pagamentos where os_id = v_os.id;
  if v_pago < v_total then
    raise exception 'Falta receber R$ % antes de entregar.',
      replace(to_char(v_total - v_pago, 'FM999999990.00'), '.', ',')
      using errcode = 'P0001';
  end if;
  if v_pago > v_total then
    raise exception 'Os pagamentos passam do total da OS. Corrija antes de entregar.'
      using errcode = 'P0001';
  end if;

  perform public.mudar_status_os(v_os.id, 'pronto', 'entregue');

  update ordens_servico
     set garantia_dias = case when v_os.interna or v_de_garantia then null
                              else public.garantia_prevista_os(v_os.id) end
   where id = v_os.id;

  insert into os_fechamento (os_id, loja_id, total, custo_pecas, comissao_percentual, comissao, lucro, tecnico_id)
  values (v_os.id, v_os.loja_id, v_total, v_custo, v_pct, v_comissao, v_total - v_custo - v_comissao, v_os.tecnico_id);

  -- Conserto de aparelho do estoque: o custo das peças passa a fazer parte do custo do aparelho.
  if v_os.aparelho_estoque_id is not null and v_custo > 0 then
    update aparelhos_custo set custo = custo + v_custo where aparelho_id = v_os.aparelho_estoque_id;
  end if;
end;
$$;
