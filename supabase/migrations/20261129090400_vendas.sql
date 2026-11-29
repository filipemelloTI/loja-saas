-- Vendas (spec §10.1): venda numerada por loja, itens do estoque, pagamento
-- combinado e custo dos itens só para o Dono. Tudo entra pela função
-- registrar_venda, que também baixa o estoque; não há política de escrita.

alter table public.config_loja
  add column venda_ultimo_numero int not null default 0 check (venda_ultimo_numero >= 0);

create table public.vendas (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id),
  numero int not null,
  cliente_id uuid,
  vendedor_id uuid,
  subtotal numeric(12,2) not null check (subtotal >= 0),
  desconto numeric(12,2) not null default 0 check (desconto >= 0),
  total numeric(12,2) not null check (total >= 0),
  observacao text,
  criado_em timestamptz not null default now(),
  unique (id, loja_id),
  unique (loja_id, numero),
  foreign key (cliente_id, loja_id) references public.clientes (id, loja_id),
  foreign key (vendedor_id, loja_id) references public.membros (id, loja_id),
  check (desconto <= subtotal and total = subtotal - desconto)
);
create index vendas_loja_criado_idx on public.vendas (loja_id, criado_em desc);
create index vendas_cliente_idx on public.vendas (cliente_id);

create table public.venda_itens (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id),
  venda_id uuid not null,
  item_id uuid,
  aparelho_id uuid,
  descricao text not null,
  quantidade int not null check (quantidade > 0),
  preco_unitario numeric(10,2) not null check (preco_unitario >= 0),
  garantia_dias int not null default 0 check (garantia_dias >= 0),
  unique (id, loja_id),
  check ((item_id is null) <> (aparelho_id is null)),
  check (aparelho_id is null or quantidade = 1),
  foreign key (venda_id, loja_id) references public.vendas (id, loja_id),
  foreign key (item_id, loja_id) references public.estoque_itens (id, loja_id),
  foreign key (aparelho_id, loja_id) references public.aparelhos (id, loja_id)
);
create index venda_itens_venda_idx on public.venda_itens (venda_id);
create index venda_itens_aparelho_idx on public.venda_itens (aparelho_id);

create table public.venda_itens_custo (
  venda_item_id uuid primary key,
  loja_id uuid not null references public.lojas (id),
  custo_unitario numeric(10,2) not null check (custo_unitario >= 0),
  foreign key (venda_item_id, loja_id) references public.venda_itens (id, loja_id) on delete cascade
);
create index venda_itens_custo_loja_idx on public.venda_itens_custo (loja_id);

create table public.venda_pagamentos (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id),
  venda_id uuid not null,
  forma text not null,
  parcelas int,
  valor numeric(10,2) not null check (valor > 0),
  foreign key (venda_id, loja_id) references public.vendas (id, loja_id),
  check ((forma = 'credito' and parcelas between 1 and 24) or (forma <> 'credito' and parcelas is null))
);
create index venda_pagamentos_venda_idx on public.venda_pagamentos (venda_id);

-- Movimento de estoque aponta a venda de origem.
alter table public.estoque_movimentos add column venda_id uuid;
alter table public.estoque_movimentos add constraint estoque_movimentos_venda_fk
  foreign key (venda_id, loja_id) references public.vendas (id, loja_id);

-- RLS: membros da loja leem venda, itens e pagamentos; custo só o Dono. ------
alter table public.vendas enable row level security;
alter table public.venda_itens enable row level security;
alter table public.venda_itens_custo enable row level security;
alter table public.venda_pagamentos enable row level security;

create policy vendas_leitura on public.vendas for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id));
create policy venda_itens_leitura on public.venda_itens for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id));
create policy venda_pagamentos_leitura on public.venda_pagamentos for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id));
create policy venda_itens_custo_dono on public.venda_itens_custo for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id) and public.meu_perfil() = 'dono');

-- Registrar a venda ---------------------------------------------------------------
-- p_itens: [{"tipo":"aparelho","aparelho_id","preco"} | {"tipo":"item","item_id","quantidade","preco"}]
-- p_pagamentos: [{"forma","parcelas","valor"}]
create function public.registrar_venda(
  p_cliente uuid, p_itens jsonb, p_desconto numeric, p_pagamentos jsonb, p_observacao text)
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
revoke all on function public.registrar_venda(uuid, jsonb, numeric, jsonb, text) from public, anon, authenticated, service_role;
grant execute on function public.registrar_venda(uuid, jsonb, numeric, jsonb, text) to authenticated;
