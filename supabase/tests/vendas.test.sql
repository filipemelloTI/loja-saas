-- Vendas: numeração, baixa do estoque, pagamentos fechando o total, aparelho
-- exige cliente e não vende duas vezes, custo só para o Dono.
begin;
select plan(17);

grant usage on schema testes to authenticated;
grant execute on function testes.entrar_como(uuid), testes.sair() to authenticated;

create temp table ids (chave text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated;

insert into ids values
  ('dono_a',  testes.criar_usuario('dono.ven.a@teste.local')),
  ('atend_a', testes.criar_usuario('atend.ven.a@teste.local')),
  ('tec_a',   testes.criar_usuario('tec.ven.a@teste.local')),
  ('dono_b',  testes.criar_usuario('dono.ven.b@teste.local'));
insert into planos (nome, modulos, limite_usuarios) values ('TesteVendas', '{servico,estoque,vendas}', 5);
with l as (insert into lojas (nome, plano_id, modulos)
  select 'Loja A', id, '{servico,estoque,vendas}' from planos where nome = 'TesteVendas' returning id)
insert into ids select 'loja_a', id from l;
with l as (insert into lojas (nome, plano_id, modulos)
  select 'Loja B', id, '{servico,estoque,vendas}' from planos where nome = 'TesteVendas' returning id)
insert into ids select 'loja_b', id from l;
insert into membros (loja_id, user_id, nome, perfil) values
  ((select id from ids where chave = 'loja_a'), (select id from ids where chave = 'dono_a'),  'Dono A',  'dono'),
  ((select id from ids where chave = 'loja_a'), (select id from ids where chave = 'atend_a'), 'Atend A', 'atendente'),
  ((select id from ids where chave = 'loja_a'), (select id from ids where chave = 'tec_a'),   'Tec A',   'tecnico'),
  ((select id from ids where chave = 'loja_b'), (select id from ids where chave = 'dono_b'),  'Dono B',  'dono');
update config_loja set venda_numero_inicial = 100, garantia_seminovo_dias = 90, garantia_acessorio_dias = 30
 where loja_id = (select id from ids where chave = 'loja_a');
insert into clientes (loja_id, nome, telefone)
values ((select id from ids where chave = 'loja_a'), 'Cliente Venda', '13999990000');
insert into ids select 'cliente', id from clientes where nome = 'Cliente Venda' and loja_id = (select id from ids where chave = 'loja_a');

select testes.entrar_como((select id from ids where chave = 'dono_a'));
select registrar_entrada('inventario', null, null, null, null,
  '[{"tipo":"item","nome":"Capinha","tipo_item":"acessorio","quantidade":5,"custo":10},
    {"tipo":"aparelho","marca":"Apple","modelo":"iPhone 12","condicao":"seminovo","imei":"352222222222222","custo":1800}]');
select testes.sair();
insert into ids select 'capinha', id from estoque_itens where nome = 'Capinha' and loja_id = (select id from ids where chave = 'loja_a');
insert into ids select 'ap', id from aparelhos where imei = '352222222222222' and loja_id = (select id from ids where chave = 'loja_a');

create temp table j (k text primary key, v jsonb) on commit drop;
grant select on j to authenticated;
insert into j values
  ('so_capinha', jsonb_build_array(jsonb_build_object('tipo','item','item_id',(select id from ids where chave='capinha'),'quantidade',2,'preco',30))),
  ('muita_capinha', jsonb_build_array(jsonb_build_object('tipo','item','item_id',(select id from ids where chave='capinha'),'quantidade',9,'preco',30))),
  ('aparelho', jsonb_build_array(
     jsonb_build_object('tipo','aparelho','aparelho_id',(select id from ids where chave='ap'),'preco',2500),
     jsonb_build_object('tipo','item','item_id',(select id from ids where chave='capinha'),'quantidade',1,'preco',30))),
  ('pix60', '[{"forma":"pix","valor":60}]'),
  ('pix50', '[{"forma":"pix","valor":50}]'),
  ('combinado', '[{"forma":"pix","valor":1000},{"forma":"credito","parcelas":10,"valor":1480}]');

-- Técnico não vende ----------------------------------------------------------------
select testes.entrar_como((select id from ids where chave = 'tec_a'));
select throws_ok($$select registrar_venda(null, (select v from j where k='so_capinha'), 0, (select v from j where k='pix60'), null)$$,
  'P0001', 'Só o Dono e o atendente registram vendas.', 'Técnico não vende');
select testes.sair();

-- Atendente vende ------------------------------------------------------------------
select testes.entrar_como((select id from ids where chave = 'atend_a'));
select throws_ok($$select registrar_venda(null, (select v from j where k='so_capinha'), 0, (select v from j where k='pix50'), null)$$,
  'P0001', 'Os pagamentos somam R$ 50,00, mas o total é R$ 60,00.', 'Pagamento precisa fechar o total');
select throws_ok($$select registrar_venda(null, (select v from j where k='muita_capinha'), 0, '[]', null)$$,
  'P0001', 'Só há 5 de Capinha em estoque.', 'Não vende mais que o saldo');
select throws_ok($$select registrar_venda(null, (select v from j where k='so_capinha'), 61, '[]', null)$$,
  'P0001', 'O desconto precisa ficar entre zero e o subtotal.', 'Desconto acima do subtotal');
select is((select quantidade from estoque_itens where nome = 'Capinha'), 5, 'Vendas recusadas não baixaram nada');

select lives_ok($$insert into ids select 'v1', registrar_venda(null, (select v from j where k='so_capinha'), 0, (select v from j where k='pix60'), null)$$,
  'Atendente vende acessório sem cliente');
select is((select numero from vendas where id = (select id from ids where chave = 'v1')), 100, 'Numeração começa no inicial da loja');
select is((select quantidade from estoque_itens where nome = 'Capinha'), 3, 'Estoque baixou 2');
select is((select garantia_dias from venda_itens where venda_id = (select id from ids where chave = 'v1')), 30, 'Garantia de acessório');

select throws_ok($$select registrar_venda(null, (select v from j where k='aparelho'), 50, (select v from j where k='combinado'), null)$$,
  'P0001', 'Venda de aparelho precisa do cliente, por causa da garantia.', 'Aparelho exige cliente');
select lives_ok(format($$insert into ids select 'v2', registrar_venda(%L, (select v from j where k='aparelho'), 50, (select v from j where k='combinado'), null)$$,
  (select id from ids where chave = 'cliente')), 'Venda de aparelho com cliente, desconto e pagamento combinado');
select is((select total from vendas where id = (select id from ids where chave = 'v2')), 2480.00::numeric, 'Total = 2530 − 50');
select is((select situacao from aparelhos where id = (select id from ids where chave = 'ap')), 'vendido', 'Aparelho vira vendido');
select throws_ok(format($$select registrar_venda(%L, (select v from j where k='aparelho'), 50, (select v from j where k='combinado'), null)$$,
  (select id from ids where chave = 'cliente')), 'P0001', 'O aparelho iPhone 12 não está mais no estoque.', 'Não vende o mesmo aparelho duas vezes');
select is((select count(*)::int from venda_itens_custo), 0, 'Atendente não vê custo');
select testes.sair();

-- Dono vê o lucro; outra loja não vê nada --------------------------------------
select testes.entrar_como((select id from ids where chave = 'dono_a'));
select is(
  (select v.total - sum(i.quantidade * c.custo_unitario) from vendas v
     join venda_itens i on i.venda_id = v.id join venda_itens_custo c on c.venda_item_id = i.id
    where v.id = (select id from ids where chave = 'v2') group by v.total),
  670.00::numeric, 'Lucro = 2480 − (1800 + 10)');
select testes.sair();

select testes.entrar_como((select id from ids where chave = 'dono_b'));
select is((select count(*)::int from vendas), 0, 'Outra loja não vê as vendas');
select testes.sair();

select * from finish();
rollback;
