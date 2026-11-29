-- Fornecedores Fase B: listas recebidas pelo WhatsApp (Datafy). A loja é
-- identificada pelo phone_number_id cadastrado no painel da plataforma; a
-- rota do webhook (sem usuário logado) grava pela função abaixo, que só o
-- service_role chama. A gravação é a mesma da lista colada pelo Dono.

alter table public.lojas add column datafy_phone_number_id text;
create unique index lojas_datafy_unico on public.lojas (datafy_phone_number_id) where datafy_phone_number_id is not null;

-- A mesma mensagem (reenvio da Datafy) não vira duas listas.
create unique index listas_fornecedor_mensagem_unica on public.listas_fornecedor (loja_id, id_mensagem)
  where id_mensagem is not null;

create function public.gravar_lista(
  p_loja uuid, p_fornecedor uuid, p_texto text, p_itens jsonb, p_erros jsonb, p_origem text, p_id_mensagem text)
returns uuid
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_lista uuid;
begin
  if not exists (select 1 from fornecedores f where f.id = p_fornecedor and f.loja_id = p_loja and f.ativo) then
    raise exception 'Escolha um fornecedor ativo.' using errcode = 'P0001';
  end if;
  if nullif(trim(p_texto), '') is null then
    raise exception 'Cole o texto da lista.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(coalesce(p_itens, '[]')) > 2000 then
    raise exception 'Lista grande demais (mais de 2000 itens).' using errcode = 'P0001';
  end if;
  if p_id_mensagem is not null
     and exists (select 1 from listas_fornecedor l where l.loja_id = p_loja and l.id_mensagem = p_id_mensagem) then
    return null; -- já recebida
  end if;

  update listas_fornecedor set ativa = false where fornecedor_id = p_fornecedor and ativa;
  insert into listas_fornecedor (loja_id, fornecedor_id, texto, origem, id_mensagem)
  values (p_loja, p_fornecedor, p_texto, p_origem, p_id_mensagem)
  returning id into v_lista;

  insert into lista_itens (loja_id, lista_id, modelo_texto, cor, preco, regiao, condicao, bateria, categoria, texto_original)
  select p_loja, v_lista, trim(i ->> 'modelo_texto'), coalesce(i ->> 'cor', ''), (i ->> 'preco')::numeric,
         coalesce(i ->> 'regiao', ''), i ->> 'condicao', nullif(i ->> 'bateria', '')::int, i ->> 'categoria',
         coalesce(i ->> 'texto_original', '')
    from jsonb_array_elements(coalesce(p_itens, '[]')) i;
  insert into lista_erros (loja_id, lista_id, texto, motivo)
  select p_loja, v_lista, coalesce(e ->> 'texto', ''), coalesce(e ->> 'motivo', 'Não reconhecido')
    from jsonb_array_elements(coalesce(p_erros, '[]')) e;
  return v_lista;
end;
$$;
revoke all on function public.gravar_lista(uuid, uuid, text, jsonb, jsonb, text, text) from public, anon, authenticated, service_role;

-- Lista colada pelo Dono: confere o perfil e grava.
create or replace function public.registrar_lista(p_fornecedor uuid, p_texto text, p_itens jsonb, p_erros jsonb)
returns uuid
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_loja uuid := public.minha_loja();
begin
  if v_loja is null or not public.loja_liberada(v_loja) or public.em_suporte()
     or public.meu_perfil() is distinct from 'dono' then
    raise exception 'Só o Dono registra listas de fornecedor.' using errcode = 'P0001';
  end if;
  return public.gravar_lista(v_loja, p_fornecedor, p_texto, p_itens, p_erros, 'manual', null);
end;
$$;

-- Lista recebida pelo WhatsApp: só o servidor (service_role), loja liberada.
create function public.registrar_lista_recebida(
  p_loja uuid, p_fornecedor uuid, p_texto text, p_itens jsonb, p_erros jsonb, p_id_mensagem text)
returns uuid
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if not public.loja_liberada(p_loja)
     or not exists (select 1 from lojas l where l.id = p_loja and 'fornecedores' = any (l.modulos)) then
    return null;
  end if;
  return public.gravar_lista(p_loja, p_fornecedor, p_texto, p_itens, p_erros, 'whatsapp', nullif(trim(p_id_mensagem), ''));
end;
$$;
revoke all on function public.registrar_lista_recebida(uuid, uuid, text, jsonb, jsonb, text) from public, anon, authenticated, service_role;
grant execute on function public.registrar_lista_recebida(uuid, uuid, text, jsonb, jsonb, text) to service_role;
