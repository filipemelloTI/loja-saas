-- Fornecedores (spec §11): listas de preço recebidas, itens extraídos, erros
-- e DePara. Tudo só do Dono (são preços de custo). A lista nova de um
-- fornecedor desativa a anterior inteira (registrar_lista faz as duas coisas
-- juntas). O DePara é aplicado na leitura, então não há reprocessamento.

create table public.listas_fornecedor (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id),
  fornecedor_id uuid not null,
  recebida_em timestamptz not null default now(),
  texto text not null check (length(texto) between 1 and 50000),
  ativa boolean not null default true,
  origem text not null default 'manual' check (origem in ('manual', 'whatsapp')),
  id_mensagem text,
  unique (id, loja_id),
  foreign key (fornecedor_id, loja_id) references public.fornecedores (id, loja_id)
);
create index listas_fornecedor_loja_idx on public.listas_fornecedor (loja_id, recebida_em desc);
create index listas_fornecedor_forn_idx on public.listas_fornecedor (fornecedor_id, recebida_em desc);
-- Uma lista ativa por fornecedor.
create unique index listas_fornecedor_uma_ativa on public.listas_fornecedor (fornecedor_id) where ativa;

create table public.lista_itens (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id),
  lista_id uuid not null,
  modelo_texto text not null,
  cor text not null default '',
  preco numeric(10,2) not null check (preco > 0),
  regiao text not null default '',
  condicao text not null check (condicao in ('Lacrado', 'Seminovo', 'CPO')),
  bateria int check (bateria between 0 and 100),
  categoria text not null check (categoria in ('iphone', 'outro')),
  texto_original text not null,
  foreign key (lista_id, loja_id) references public.listas_fornecedor (id, loja_id) on delete cascade
);
create index lista_itens_lista_idx on public.lista_itens (lista_id);

create table public.lista_erros (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id),
  lista_id uuid not null,
  texto text not null,
  motivo text not null,
  resolvido boolean not null default false,
  foreign key (lista_id, loja_id) references public.listas_fornecedor (id, loja_id) on delete cascade
);
create index lista_erros_lista_idx on public.lista_erros (lista_id);

create table public.depara (
  id uuid primary key default gen_random_uuid(),
  loja_id uuid not null references public.lojas (id),
  texto text not null check (length(trim(texto)) > 0),
  produto text not null check (length(trim(produto)) > 0),
  criado_em timestamptz not null default now()
);
create unique index depara_texto_unico on public.depara (loja_id, lower(trim(texto)));

-- RLS: só o Dono --------------------------------------------------------------
alter table public.listas_fornecedor enable row level security;
alter table public.lista_itens enable row level security;
alter table public.lista_erros enable row level security;
alter table public.depara enable row level security;

create policy listas_dono_leitura on public.listas_fornecedor for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id) and public.meu_perfil() = 'dono');
create policy lista_itens_dono_leitura on public.lista_itens for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id) and public.meu_perfil() = 'dono');
create policy lista_erros_dono_leitura on public.lista_erros for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id) and public.meu_perfil() = 'dono');
create policy lista_erros_dono_resolve on public.lista_erros for update to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id) and public.meu_perfil() = 'dono' and not public.em_suporte())
  with check (loja_id = public.minha_loja() and public.loja_liberada(loja_id) and public.meu_perfil() = 'dono' and not public.em_suporte());
create policy depara_dono_leitura on public.depara for select to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id) and public.meu_perfil() = 'dono');
create policy depara_dono_escreve on public.depara for all to authenticated
  using (loja_id = public.minha_loja() and public.loja_liberada(loja_id) and public.meu_perfil() = 'dono' and not public.em_suporte())
  with check (loja_id = public.minha_loja() and public.loja_liberada(loja_id) and public.meu_perfil() = 'dono' and not public.em_suporte());

-- Registrar a lista: desativa a anterior do fornecedor e grava itens e erros. ----
create function public.registrar_lista(p_fornecedor uuid, p_texto text, p_itens jsonb, p_erros jsonb)
returns uuid
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_loja uuid := public.minha_loja();
  v_lista uuid;
begin
  if v_loja is null or not public.loja_liberada(v_loja) or public.em_suporte()
     or public.meu_perfil() is distinct from 'dono' then
    raise exception 'Só o Dono registra listas de fornecedor.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from fornecedores f where f.id = p_fornecedor and f.loja_id = v_loja and f.ativo) then
    raise exception 'Escolha um fornecedor ativo.' using errcode = 'P0001';
  end if;
  if nullif(trim(p_texto), '') is null then
    raise exception 'Cole o texto da lista.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(coalesce(p_itens, '[]')) > 2000 then
    raise exception 'Lista grande demais (mais de 2000 itens).' using errcode = 'P0001';
  end if;

  update listas_fornecedor set ativa = false where fornecedor_id = p_fornecedor and ativa;
  insert into listas_fornecedor (loja_id, fornecedor_id, texto) values (v_loja, p_fornecedor, p_texto)
  returning id into v_lista;

  insert into lista_itens (loja_id, lista_id, modelo_texto, cor, preco, regiao, condicao, bateria, categoria, texto_original)
  select v_loja, v_lista, trim(i ->> 'modelo_texto'), coalesce(i ->> 'cor', ''), (i ->> 'preco')::numeric,
         coalesce(i ->> 'regiao', ''), i ->> 'condicao', nullif(i ->> 'bateria', '')::int, i ->> 'categoria',
         coalesce(i ->> 'texto_original', '')
    from jsonb_array_elements(coalesce(p_itens, '[]')) i;
  insert into lista_erros (loja_id, lista_id, texto, motivo)
  select v_loja, v_lista, coalesce(e ->> 'texto', ''), coalesce(e ->> 'motivo', 'Não reconhecido')
    from jsonb_array_elements(coalesce(p_erros, '[]')) e;
  return v_lista;
end;
$$;
revoke all on function public.registrar_lista(uuid, text, jsonb, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.registrar_lista(uuid, text, jsonb, jsonb) to authenticated;
