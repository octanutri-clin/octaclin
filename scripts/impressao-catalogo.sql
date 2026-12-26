-- Impressao do catalogo publico de alimentos, calculada no servidor: so o hash sai do banco.
-- Usa a linha inteira e as colunas, porque migration pode mudar valores sem trocar hash_registro.
set timezone = 'UTC';
set datestyle = 'ISO, YMD';
set bytea_output = 'hex';
set extra_float_digits = 1;
select encode(sha256(convert_to(
  (select string_agg(attname || ':' || format_type(atttypid, atttypmod), ',' order by attnum)
     from pg_attribute
    where attrelid = 'public.alimentos_composicao'::regclass and attnum > 0 and not attisdropped)
  || '|' ||
  (select count(*) || ':' || coalesce(string_agg(encode(sha256(convert_to(a::text, 'UTF8')), 'hex'), '' order by a.id), '')
     from public.alimentos_composicao a),
  'UTF8')), 'hex');
