-- Técnico vê a própria comissão (spec §12) quando o Dono liga
-- config_loja.tecnico_ve_propria_comissao. Ele não lê os_fechamento (só o
-- Dono lê); esta função devolve só os números dele, e nada quando a opção
-- está desligada.

create function public.minha_comissao(p_inicio date, p_fim date)
returns jsonb
language plpgsql stable security definer
set search_path = public, pg_temp
as $$
declare
  v_loja uuid := public.minha_loja();
  v_membro uuid;
  v_liga boolean;
begin
  if v_loja is null or not public.loja_liberada(v_loja) or public.em_suporte() then
    return null;
  end if;
  if p_inicio is null or p_fim is null or p_fim < p_inicio or p_fim - p_inicio > 400 then
    return null;
  end if;
  select coalesce(c.tecnico_ve_propria_comissao, false) into v_liga from config_loja c where c.loja_id = v_loja;
  if not coalesce(v_liga, false) then
    return null;
  end if;
  select m.id into v_membro from membros m where m.user_id = auth.uid() and m.loja_id = v_loja and m.ativo;
  if v_membro is null then
    return null;
  end if;

  return jsonb_build_object(
    'ganhou_periodo', coalesce((select sum(f.comissao) from os_fechamento f where f.tecnico_id = v_membro
                                 and (f.fechado_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim), 0),
    'pago_periodo', coalesce((select sum(p.valor) from comissao_pagamentos p where p.membro_id = v_membro
                               and p.data between p_inicio and p_fim), 0),
    'saldo', public.saldo_comissao(v_membro),
    'os', coalesce((select jsonb_agg(jsonb_build_object('numero', o.numero, 'comissao', f.comissao, 'fechado_em', f.fechado_em)
                                     order by f.fechado_em desc)
                      from os_fechamento f join ordens_servico o on o.id = f.os_id
                     where f.tecnico_id = v_membro and f.comissao > 0
                       and (f.fechado_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim), '[]'::jsonb));
end;
$$;
revoke all on function public.minha_comissao(date, date) from public, anon, authenticated, service_role;
grant execute on function public.minha_comissao(date, date) to authenticated;
