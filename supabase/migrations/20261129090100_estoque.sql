-- Estoque (spec §9): fornecedores, itens por quantidade, aparelhos por unidade,
-- compras e o histórico de movimentos.
--
-- Mesmo padrão de servicos/servicos_custo e os_pecas/os_pecas_custo: tudo que é
-- custo fica numa tabela à parte que só o Dono lê. Quantidade e situação final
-- (vendido/baixado) só mudam pelas funções de 20261129090200, que gravam o
-- movimento junto; por isso não há política de escrita nas tabelas de custo,
-- de compras nem de movimentos.

-- Fornecedores (cadastro único, o mesmo do módulo Fornecedores) -------------
create table public.fornecedores (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id),
  nome text not null check (length(trim(nome)) > 0),
  telefones text[] not null default '{}',
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (id, loja_id)
);
create index fornecedores_loja_idx on public.fornecedores (loja_id);

-- Itens por quantidade (peças e acessórios) ----------------------------------
create table public.estoque_itens (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id),
  tipo text not null check (tipo in ('peca', 'acessorio')),
  nome text not null check (length(trim(nome)) > 0),
  quantidade int not null default 0 check (quantidade >= 0),
  estoque_minimo int not null default 0 check (estoque_minimo >= 0),
  preco_venda numeric(10,2) check (preco_venda >= 0),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (id, loja_id)
);
create index estoque_itens_loja_idx on public.estoque_itens (loja_id);
create unique index estoque_itens_nome_unico on public.estoque_itens (loja_id, lower(trim(nome)));

create table public.estoque_itens_custo (
  item_id uuid primary key,
  loja_id uuid not null references public.lojas (id),
  custo_medio numeric(10,2) not null default 0 check (custo_medio >= 0),
  foreign key (item_id, loja_id) references public.estoque_itens (id, loja_id) on delete cascade
);
create index estoque_itens_custo_loja_idx on public.estoque_itens_custo (loja_id);

-- Aparelhos por unidade ------------------------------------------------------
create table public.aparelhos (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id),
  marca text not null check (length(trim(marca)) > 0),
  modelo text not null check (length(trim(modelo)) > 0),
  cor text,
  armazenamento text,
  condicao text not null check (condicao in ('novo', 'seminovo')),
  bateria int check (bateria between 0 and 100),
  imei text,
  preco_venda numeric(10,2) check (preco_venda >= 0),
  situacao text not null default 'disponivel'
    check (situacao in ('em_preparacao', 'disponivel', 'reservado', 'vendido', 'baixado')),
  observacao text,
  entrada_em timestamptz not null default now(),
  unique (id, loja_id)
);
create index aparelhos_loja_idx on public.aparelhos (loja_id);
-- O mesmo IMEI não fica duas vezes no estoque ativo, mas pode voltar (troca) depois de vendido.
create unique index aparelhos_imei_ativo on public.aparelhos (loja_id, imei)
  where imei is not null and situacao in ('em_preparacao', 'disponivel', 'reservado');

create table public.aparelhos_custo (
  aparelho_id uuid primary key,
  loja_id uuid not null references public.lojas (id),
  custo numeric(10,2) not null check (custo >= 0),
  foreign key (aparelho_id, loja_id) references public.aparelhos (id, loja_id) on delete cascade
);
create index aparelhos_custo_loja_idx on public.aparelhos_custo (loja_id);

-- Compras -------------------------------------------------------------------
create table public.compras (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id),
  fornecedor_id uuid not null,
  data date not null,
  forma_pagamento text,
  observacao text,
  total numeric(12,2) not null check (total >= 0),
  criado_por uuid not null,
  criado_em timestamptz not null default now(),
  unique (id, loja_id),
  foreign key (fornecedor_id, loja_id) references public.fornecedores (id, loja_id)
);
create index compras_loja_idx on public.compras (loja_id);

-- Movimentos ----------------------------------------------------------------
create table public.estoque_movimentos (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id),
  item_id uuid,
  aparelho_id uuid,
  direcao text not null check (direcao in ('entrada', 'saida')),
  motivo text not null check (motivo in (
    'compra', 'inventario', 'devolucao_cliente',
    'perda', 'devolucao_fornecedor', 'ajuste',
    'venda', 'os', 'troca')),
  quantidade int not null check (quantidade > 0),
  compra_id uuid,
  observacao text,
  criado_por uuid not null,
  criado_em timestamptz not null default now(),
  check ((item_id is null) <> (aparelho_id is null)),
  unique (id, loja_id),
  foreign key (item_id, loja_id) references public.estoque_itens (id, loja_id),
  foreign key (aparelho_id, loja_id) references public.aparelhos (id, loja_id),
  foreign key (compra_id, loja_id) references public.compras (id, loja_id)
);
create index estoque_movimentos_loja_idx on public.estoque_movimentos (loja_id, criado_em desc);
create index estoque_movimentos_item_idx on public.estoque_movimentos (item_id);
create index estoque_movimentos_aparelho_idx on public.estoque_movimentos (aparelho_id);

create table public.estoque_movimentos_custo (
  movimento_id uuid primary key,
  loja_id uuid not null references public.lojas (id),
  custo_unitario numeric(10,2) not null check (custo_unitario >= 0),
  foreign key (movimento_id, loja_id) references public.estoque_movimentos (id, loja_id) on delete cascade
);
create index estoque_movimentos_custo_loja_idx on public.estoque_movimentos_custo (loja_id);

-- Travas: quantidade e situação final só pelas funções -----------------------
create function public.proteger_estoque_item()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' and new.quantidade <> 0 then
      raise exception 'A quantidade entra por uma entrada de estoque.' using errcode = 'P0001';
    end if;
    if tg_op = 'UPDATE' and (new.quantidade <> old.quantidade or new.loja_id <> old.loja_id) then
      raise exception 'A quantidade muda só por entrada ou saída de estoque.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
create trigger proteger_estoque_item before insert or update on public.estoque_itens
  for each row execute function public.proteger_estoque_item();

create function public.proteger_aparelho()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.loja_id <> old.loja_id or new.entrada_em <> old.entrada_em then
      raise exception 'Não é permitido mudar a loja ou a data de entrada do aparelho.' using errcode = 'P0001';
    end if;
    if old.situacao in ('vendido', 'baixado') then
      raise exception 'Este aparelho já saiu do estoque.' using errcode = 'P0001';
    end if;
    if new.situacao in ('vendido', 'baixado') then
      raise exception 'A saída do aparelho é registrada pela venda ou pela baixa.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
create trigger proteger_aparelho before update on public.aparelhos
  for each row execute function public.proteger_aparelho();

-- RLS -----------------------------------------------------------------------
alter table public.fornecedores enable row level security;
alter table public.estoque_itens enable row level security;
alter table public.estoque_itens_custo enable row level security;
alter table public.aparelhos enable row level security;
alter table public.aparelhos_custo enable row level security;
alter table public.compras enable row level security;
alter table public.estoque_movimentos enable row level security;
alter table public.estoque_movimentos_custo enable row level security;

-- Itens, aparelhos e movimentos: os três perfis consultam.
create policy estoque_itens_leitura on public.estoque_itens for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id));
create policy aparelhos_leitura on public.aparelhos for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id));
create policy estoque_movimentos_leitura on public.estoque_movimentos for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id));

-- Cadastro do item (nome, mínimo, preço) e do aparelho: só o Dono, fora do suporte.
create policy estoque_itens_dono_insere on public.estoque_itens for insert to authenticated
  with check (loja_id = public.minha_loja() and public.loja_liberada(loja_id)
    and public.meu_perfil() = 'dono' and not public.em_suporte());
create policy estoque_itens_dono_altera on public.estoque_itens for update to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id)
    and public.meu_perfil() = 'dono' and not public.em_suporte())
  with check (loja_id = public.minha_loja() and public.loja_liberada(loja_id)
    and public.meu_perfil() = 'dono' and not public.em_suporte());
create policy aparelhos_dono_altera on public.aparelhos for update to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id)
    and public.meu_perfil() = 'dono' and not public.em_suporte())
  with check (loja_id = public.minha_loja() and public.loja_liberada(loja_id)
    and public.meu_perfil() = 'dono' and not public.em_suporte());

-- Fornecedores: só o Dono lê e grava (preço de custo é assunto do Dono).
create policy fornecedores_dono_leitura on public.fornecedores for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id) and public.meu_perfil() = 'dono');
create policy fornecedores_dono_escreve on public.fornecedores for all to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id)
    and public.meu_perfil() = 'dono' and not public.em_suporte())
  with check (loja_id = public.minha_loja() and public.loja_liberada(loja_id)
    and public.meu_perfil() = 'dono' and not public.em_suporte());

-- Custos e compras: só o Dono lê; a escrita é das funções.
create policy estoque_itens_custo_dono on public.estoque_itens_custo for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id) and public.meu_perfil() = 'dono');
create policy aparelhos_custo_dono on public.aparelhos_custo for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id) and public.meu_perfil() = 'dono');
create policy compras_dono on public.compras for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id) and public.meu_perfil() = 'dono');
create policy estoque_movimentos_custo_dono on public.estoque_movimentos_custo for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id) and public.meu_perfil() = 'dono');

create trigger auditoria_compras after insert or update or delete on public.compras
  for each row execute function public.registrar_auditoria();
