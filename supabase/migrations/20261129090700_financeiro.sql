-- Financeiro (spec §12 e regras do §13.1): despesas, pagamento de comissão e
-- o resumo do período por competência, no fuso de São Paulo. Só o Dono.

create table public.despesas (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id),
  data date not null,
  descricao text not null check (length(trim(descricao)) between 1 and 120),
  categoria text not null check (categoria in ('fixa', 'variavel')),
  valor numeric(10,2) not null check (valor > 0),
  criado_em timestamptz not null default now()
);
create index despesas_loja_data_idx on public.despesas (loja_id, data);

create table public.comissao_pagamentos (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id),
  membro_id uuid not null,
  data date not null,
  valor numeric(10,2) not null check (valor > 0),
  observacao text,
  criado_em timestamptz not null default now(),
  foreign key (membro_id, loja_id) references public.membros (id, loja_id)
);
create index comissao_pagamentos_membro_idx on public.comissao_pagamentos (membro_id);

alter table public.despesas enable row level security;
alter table public.comissao_pagamentos enable row level security;

create policy despesas_dono_leitura on public.despesas for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id) and public.meu_perfil() = 'dono');
create policy despesas_dono_escreve on public.despesas for all to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id) and public.meu_perfil() = 'dono' and not public.em_suporte())
  with check (loja_id = public.minha_loja() and public.loja_liberada(loja_id) and public.meu_perfil() = 'dono' and not public.em_suporte());
create policy comissao_pagamentos_dono_leitura on public.comissao_pagamentos for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id) and public.meu_perfil() = 'dono');

create function public.exigir_dono_financeiro()
returns uuid language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_loja uuid := public.minha_loja();
begin
  if v_loja is null or not public.loja_liberada(v_loja) or public.meu_perfil() is distinct from 'dono' then
    raise exception 'Só o Dono vê o financeiro.' using errcode = 'P0001';
  end if;
  return v_loja;
end;
$$;
revoke all on function public.exigir_dono_financeiro() from public, anon, authenticated, service_role;

-- Comissão: devida (congelada na entrega da OS) menos o que já foi pago.
create function public.saldo_comissao(p_membro uuid)
returns numeric language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select sum(f.comissao) from os_fechamento f where f.tecnico_id = p_membro), 0)
       - coalesce((select sum(p.valor) from comissao_pagamentos p where p.membro_id = p_membro), 0);
$$;
revoke all on function public.saldo_comissao(uuid) from public, anon, authenticated, service_role;

create function public.registrar_pagamento_comissao(p_membro uuid, p_valor numeric, p_data date, p_observacao text)
returns void
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_loja uuid := public.exigir_dono_financeiro();
  v_saldo numeric;
begin
  if public.em_suporte() then
    raise exception 'Só o Dono vê o financeiro.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from membros m where m.id = p_membro and m.loja_id = v_loja) then
    raise exception 'Técnico não encontrado.' using errcode = 'P0001';
  end if;
  if p_valor is null or p_valor <= 0 then
    raise exception 'Informe o valor pago.' using errcode = 'P0001';
  end if;
  perform 1 from membros where id = p_membro for update;
  v_saldo := public.saldo_comissao(p_membro);
  if p_valor > v_saldo then
    raise exception 'O pagamento passa do saldo de comissão (R$ %).',
      replace(to_char(v_saldo, 'FM999999990.00'), '.', ',') using errcode = 'P0001';
  end if;
  insert into comissao_pagamentos (loja_id, membro_id, data, valor, observacao)
  values (v_loja, p_membro, coalesce(p_data, (now() at time zone 'America/Sao_Paulo')::date), p_valor, nullif(trim(p_observacao), ''));
end;
$$;
revoke all on function public.registrar_pagamento_comissao(uuid, numeric, date, text) from public, anon, authenticated, service_role;
grant execute on function public.registrar_pagamento_comissao(uuid, numeric, date, text) to authenticated;

-- Resumo do período --------------------------------------------------------------
create function public.resumo_financeiro(p_inicio date, p_fim date)
returns jsonb
language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare
  v_loja uuid := public.exigir_dono_financeiro();
  v_os jsonb;
  v_dev jsonb;
  v_ven jsonb;
  v_despesas numeric;
  v_compras numeric;
  v_comissoes jsonb;
begin
  if p_inicio is null or p_fim is null or p_fim < p_inicio or p_fim - p_inicio > 400 then
    raise exception 'Período inválido.' using errcode = 'P0001';
  end if;

  -- OS na data da entrega (o sinal recebido antes já está no total congelado).
  select jsonb_build_object('quantidade', count(*), 'receita', coalesce(sum(f.total), 0),
                            'custo', coalesce(sum(f.custo_pecas), 0), 'comissao', coalesce(sum(f.comissao), 0))
    into v_os
    from os_fechamento f
   where f.loja_id = v_loja and (f.fechado_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim;

  -- OS devolvida: conta o que foi recebido (taxa de avaliação, sinal), na data da devolução.
  select jsonb_build_object('quantidade', count(distinct o.id), 'receita', coalesce(sum(p.valor), 0))
    into v_dev
    from ordens_servico o join os_pagamentos p on p.os_id = o.id
   where o.loja_id = v_loja and o.status = 'devolvido'
     and (o.encerrada_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim;

  -- Vendas concluídas na data da venda; custo dos itens vendidos.
  select jsonb_build_object('quantidade', count(*), 'receita', coalesce(sum(v.total), 0),
                            'custo', coalesce(sum((select sum(i.quantidade * c.custo_unitario)
                                                     from venda_itens i join venda_itens_custo c on c.venda_item_id = i.id
                                                    where i.venda_id = v.id)), 0))
    into v_ven
    from vendas v
   where v.loja_id = v_loja and v.status = 'concluida'
     and (v.criado_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim;

  select coalesce(sum(valor), 0) into v_despesas from despesas where loja_id = v_loja and data between p_inicio and p_fim;
  select coalesce(sum(total), 0) into v_compras from compras where loja_id = v_loja and data between p_inicio and p_fim;

  select coalesce(jsonb_agg(jsonb_build_object(
           'membro_id', m.id, 'nome', m.nome,
           'devido_periodo', coalesce((select sum(f.comissao) from os_fechamento f where f.tecnico_id = m.id
                                        and (f.fechado_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim), 0),
           'pago_periodo', coalesce((select sum(p.valor) from comissao_pagamentos p where p.membro_id = m.id
                                      and p.data between p_inicio and p_fim), 0),
           'saldo', public.saldo_comissao(m.id)) order by m.nome), '[]')
    into v_comissoes
    from membros m
   where m.loja_id = v_loja
     and (exists (select 1 from os_fechamento f where f.tecnico_id = m.id and f.comissao > 0)
          or exists (select 1 from comissao_pagamentos p where p.membro_id = m.id));

  return jsonb_build_object('os', v_os, 'devolucoes', v_dev, 'vendas', v_ven, 'despesas', v_despesas,
                            'compras', v_compras, 'comissoes', v_comissoes);
end;
$$;
revoke all on function public.resumo_financeiro(date, date) from public, anon, authenticated, service_role;
grant execute on function public.resumo_financeiro(date, date) to authenticated;
