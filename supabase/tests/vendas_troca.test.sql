-- Vendas Fase B: troca (aparelho do cliente abate no pagamento e entra no
-- estoque) e cancelamento pelo Dono (tudo volta).
begin;
select plan(16);

grant usage on schema testes to authenticated;
grant execute on function testes.entrar_como(uuid), testes.sair() to authenticated;

create temp table ids (chave text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated;

insert into ids values
  ('dono_a',  testes.criar_usuario('dono.trc.a@teste.local')),
  ('atend_a', testes.criar_usuario('atend.trc.a@teste.local'));
insert into planos (nome, modulos, limite_usuarios) values ('TesteTroca', '{servico,estoque,vendas}', 5);
with l as (insert into lojas (nome, plano_id, modulos)
  select 'Loja A', id, '{servico,estoque,vendas}' from planos where nome = 'TesteTroca' returning id)
insert into ids select 'loja_a', id from l;
insert into membros (loja_id, user_id, nome, perfil) values
  ((select id from ids where chave = 'loja_a'), (select id from ids where chave = 'dono_a'),  'Dono A',  'dono'),
  ((select id from ids where chave = 'loja_a'), (select id from ids where chave = 'atend_a'), 'Atend A', 'atendente');
insert into clientes (loja_id, nome, telefone) values ((select id from ids where chave = 'loja_a'), 'Cliente Troca', '13999990001');
insert into ids select 'cliente', id from clientes where nome = 'Cliente Troca' and loja_id = (select id from ids where chave = 'loja_a');

select testes.entrar_como((select id from ids where chave = 'dono_a'));
select registrar_entrada('inventario', null, null, null, null,
  '[{"tipo":"item","nome":"Película","tipo_item":"acessorio","quantidade":4,"custo":5},
    {"tipo":"aparelho","marca":"Apple","modelo":"iPhone 13","condicao":"seminovo","imei":"353333333333333","custo":2500}]');
select testes.sair();
insert into ids select 'pel', id from estoque_itens where nome = 'Película' and loja_id = (select id from ids where chave = 'loja_a');
insert into ids select 'ap', id from aparelhos where imei = '353333333333333' and loja_id = (select id from ids where chave = 'loja_a');

create temp table j (k text primary key, v jsonb) on commit drop;
grant select on j to authenticated;
insert into j values
  ('itens', jsonb_build_array(
     jsonb_build_object('tipo','aparelho','aparelho_id',(select id from ids where chave='ap'),'preco',3200),
     jsonb_build_object('tipo','item','item_id',(select id from ids where chave='pel'),'quantidade',2,'preco',25))),
  ('troca', '{"marca":"Apple","modelo":"iPhone 11","imei":"354444444444444","bateria":"81","estado":"Tela riscada","valor":1200}'),
  ('troca_cara', '{"marca":"Apple","modelo":"iPhone 15","valor":5000}'),
  ('troca_imei_repetido', '{"marca":"Apple","modelo":"iPhone 13","imei":"353333333333333","valor":100}'),
  ('pix2050', '[{"forma":"pix","valor":2050}]');

select testes.entrar_como((select id from ids where chave = 'atend_a'));
select throws_ok($$select registrar_venda(null, (select v from j where k='itens'), 0, (select v from j where k='pix2050'), null, (select v from j where k='troca'))$$,
  'P0001', 'Venda de aparelho precisa do cliente, por causa da garantia.', 'Troca sem cliente cai antes');
select throws_ok(format($$select registrar_venda(%L, (select v from j where k='itens'), 0, '[]', null, (select v from j where k='troca_cara'))$$,
  (select id from ids where chave='cliente')), 'P0001', 'O valor da troca passa do total da venda.', 'Troca acima do total');
select throws_ok(format($$select registrar_venda(%L, (select v from j where k='itens'), 0, (select v from j where k='pix2050'), null, (select v from j where k='troca_imei_repetido'))$$,
  (select id from ids where chave='cliente')), 'P0001', null, 'IMEI da troca repete o estoque');
select is((select situacao from aparelhos where id = (select id from ids where chave='ap')), 'disponivel', 'Recusas não mexeram no estoque');

select lives_ok(format($$insert into ids select 'v', registrar_venda(%L, (select v from j where k='itens'), 0, (select v from j where k='pix2050'), null, (select v from j where k='troca'))$$,
  (select id from ids where chave='cliente')), 'Venda de 3.250 com troca de 1.200 + Pix 2.050');
insert into ids select 'ap_troca', aparelho_id from venda_trocas where venda_id = (select id from ids where chave='v');
select is((select situacao from aparelhos where id = (select id from ids where chave='ap_troca')), 'em_preparacao', 'Aparelho da troca entra em preparação');
select is((select valor from venda_pagamentos where venda_id = (select id from ids where chave='v') and forma = 'troca'), 1200.00::numeric,
  'Troca vira pagamento');
select throws_ok(format($$select cancelar_venda(%L, 'Desistiu')$$, (select id from ids where chave='v')),
  'P0001', 'Só o Dono cancela vendas.', 'Atendente não cancela');
select testes.sair();

select testes.entrar_como((select id from ids where chave = 'dono_a'));
select is((select custo from aparelhos_custo where aparelho_id = (select id from ids where chave='ap_troca')), 1200.00::numeric,
  'Custo do aparelho da troca = valor abatido');
select throws_ok(format($$select cancelar_venda(%L, '  ')$$, (select id from ids where chave='v')),
  'P0001', 'Diga o motivo do cancelamento.', 'Motivo obrigatório');
select lives_ok(format($$select cancelar_venda(%L, 'Cliente desistiu')$$, (select id from ids where chave='v')), 'Dono cancela');
select is((select situacao from aparelhos where id = (select id from ids where chave='ap')), 'disponivel', 'Aparelho vendido volta a Disponível');
select is((select quantidade from estoque_itens where id = (select id from ids where chave='pel')), 4, 'Películas voltam ao estoque');
select is((select situacao from aparelhos where id = (select id from ids where chave='ap_troca')), 'baixado', 'Aparelho da troca sai do estoque');
select is((select status from vendas where id = (select id from ids where chave='v')), 'cancelada', 'Venda fica cancelada');
select throws_ok(format($$select cancelar_venda(%L, 'De novo')$$, (select id from ids where chave='v')),
  'P0001', 'Esta venda já foi cancelada.', 'Não cancela duas vezes');
select testes.sair();

select * from finish();
rollback;
