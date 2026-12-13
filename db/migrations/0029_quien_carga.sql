-- ═══════════════════════════════════════════════════════════════════════
-- 0029 · Quién carga, en todo lo que se carga desde el punto
--
-- Se entra con el PIN del punto, así que la cuenta dice dónde se cargó pero no
-- quién. La Secretaría pidió saber quién carga cada cosa, y obligatorio: el
-- vigilador escribe su nombre al empezar el turno y la app lo pega a todo lo
-- que registra mientras tanto.
--
-- movimientos ya tenía la columna desde la 0020 (`registrado_por`, escrita a
-- mano como en los formularios en papel). Acá la suman las otras cuatro cosas
-- que se cargan desde el celular, con el mismo nombre, y v_movimientos la
-- expone para el listado, el detalle y el Excel.
--
-- No es not null: lo cargado antes no tiene quién, y lo que carga la
-- coordinación desde el panel ya lo dice su cuenta, que es de una persona.
-- ═══════════════════════════════════════════════════════════════════════

alter table salidas_contenedor add column if not exists registrado_por text;
alter table conteos_diarios    add column if not exists registrado_por text;
alter table pedidos_recambio   add column if not exists registrado_por text;
alter table pila_controles     add column if not exists registrado_por text;

comment on column salidas_contenedor.registrado_por is
  'Nombre que escribió el vigilador al empezar el turno. La cuenta es la del punto: no dice quién.';
comment on column conteos_diarios.registrado_por is
  'Nombre que escribió el vigilador al empezar el turno. Si se corrige el día, queda el de quien corrigió.';
comment on column pedidos_recambio.registrado_por is
  'Nombre que escribió el vigilador al empezar el turno. La cuenta es la del punto: no dice quién.';
comment on column pila_controles.registrado_por is
  'Nombre que escribió el operario o vigilador al empezar el turno. registrado_por_id es la cuenta.';

-- La misma vista de la 0012 con una columna más, al final: así create or
-- replace alcanza y no hay que tirar lo que dependa de ella.
create or replace view v_movimientos with (security_invoker = true) as
select
  m.id,
  m.numero,
  m.flujo,
  m.tipo,
  m.estado,
  m.ocurrido_en,
  m.carga_diferida,
  m.creado_en,
  m.observaciones,
  m.tipo_valorizacion,
  m.vecino_sin_datos,
  m.motivo_anulacion,
  m.anulado_en,

  s.id       as sitio_id,
  s.nombre   as sitio_nombre,
  s.codigo   as sitio_codigo,

  m.origen_clase,
  coalesce(os.nombre, oe.nombre, case when m.origen_clase = 'vecino' then 'Vecino' end, m.origen_detalle)
    as origen_nombre,
  m.destino_clase,
  coalesce(ds.nombre, de.nombre, case when m.destino_clase = 'vecino' then 'Vecino' end, m.destino_detalle)
    as destino_nombre,
  de.tipo    as destino_entidad_tipo,

  v.patente  as patente,
  v.tipo     as vehiculo_tipo,
  ch.nombre  as chofer_nombre,
  au.nombre  as autorizante_nombre,
  vg.nombre  as vigilador_nombre,
  p.nombre   as cargado_por_nombre,
  m.cargado_por_id,

  r.items,
  r.materiales,
  r.cantidad_total,
  r.unidad_nombre,
  r.unidad_plural,
  r.unidad_decimales,

  m.registrado_por
from movimientos m
  join sitios s               on s.id  = m.sitio_id
  left join sitios os         on os.id = m.origen_sitio_id
  left join entidades_publicas oe on oe.id = m.origen_entidad_id
  left join sitios ds         on ds.id = m.destino_sitio_id
  left join entidades_publicas de on de.id = m.destino_entidad_id
  left join vehiculos v       on v.id  = m.vehiculo_id
  left join personas_publicas ch on ch.id = m.chofer_id
  left join personas_publicas au on au.id = m.autorizado_por_id
  left join personas_publicas vg on vg.id = m.vigilador_id
  left join perfiles p        on p.id  = m.cargado_por_id
  left join lateral (
    select
      count(*)                                                as items,
      string_agg(mt.nombre, ' + ' order by mt.nombre)         as materiales,
      sum(i.cantidad)                                         as cantidad_total,
      case when count(distinct i.unidad_id) = 1 then min(u.nombre)        end as unidad_nombre,
      case when count(distinct i.unidad_id) = 1 then min(u.nombre_plural) end as unidad_plural,
      case when count(distinct i.unidad_id) = 1 then min(u.decimales)     end as unidad_decimales
    from movimiento_items i
      join materiales mt on mt.id = i.material_id
      join unidades u    on u.id  = i.unidad_id
    where i.movimiento_id = m.id
  ) r on true;

grant select on v_movimientos to authenticated;

-- Los pedidos de recambio y las salidas de contenedores se leen de su vista.
-- Las dos son las de la 0018 y la 0027 con un solo cambio: quién lo pidió o lo
-- anotó es el nombre escrito, y si no hay, la cuenta, como hasta ahora.
create or replace view v_pedidos_recambio with (security_invoker = true) as
select
  p.id,
  p.sitio_id,
  s.codigo   as sitio_codigo,
  s.nombre   as sitio_nombre,
  p.contenedor_id,
  p.material_id,
  m.nombre   as material,
  m.color    as material_color,
  p.estado,
  p.urgente,
  p.observaciones,
  p.pedido_en,
  p.pedido_por_id,
  coalesce(p.registrado_por, qp.nombre) as pedido_por,
  p.avisado_en,
  qa.nombre  as avisado_por,
  p.retirado_en,
  p.remito,
  p.peso_kg,
  p.motivo_cierre,

  round(extract(epoch from (coalesce(p.avisado_en, now()) - p.pedido_en)) / 3600, 1)
    as horas_hasta_aviso,
  case when p.avisado_en is not null
       then round(extract(epoch from (coalesce(p.retirado_en, now()) - p.avisado_en)) / 3600, 1)
  end as horas_hasta_retiro,
  round(extract(epoch from (coalesce(p.retirado_en, now()) - p.pedido_en)) / 3600, 1)
    as horas_totales,

  (p.estado in ('pedido', 'avisado') and p.pedido_en < now() - interval '3 days') as demorado
from pedidos_recambio p
  join sitios s          on s.id = p.sitio_id
  left join materiales m on m.id = p.material_id
  left join perfiles qp  on qp.id = p.pedido_por_id
  left join perfiles qa  on qa.id = p.avisado_por_id;

grant select on v_pedidos_recambio to authenticated;

create or replace view v_salidas_contenedor with (security_invoker = true) as
select
  s.id,
  s.sitio_id,
  si.codigo  as sitio_codigo,
  si.nombre  as sitio_nombre,
  s.salio_en,
  s.patente,
  s.chofer,
  s.destino,
  s.destino_detalle,
  s.observaciones,
  s.cargado_por_id,
  coalesce(s.registrado_por, p.nombre) as cargado_por,
  s.creado_en,
  s.anulada_en,
  pa.nombre  as anulada_por,
  s.motivo_anulacion,
  coalesce((
    select jsonb_agg(jsonb_build_object(
             'material', m.nombre,
             'color', m.color,
             'cantidad', i.cantidad,
             'unidad', u.nombre,
             'unidad_plural', u.nombre_plural,
             'unidad_codigo', u.codigo,
             'decimales', u.decimales
           ) order by m.orden, m.nombre)
      from salidas_contenedor_items i
      join materiales m on m.id = i.material_id
      join unidades u   on u.id = i.unidad_id
     where i.salida_id = s.id
  ), '[]'::jsonb) as items
from salidas_contenedor s
  join sitios si        on si.id = s.sitio_id
  left join perfiles p  on p.id = s.cargado_por_id
  left join perfiles pa on pa.id = s.anulada_por_id;

revoke all on v_salidas_contenedor from anon, authenticated;
grant select on v_salidas_contenedor to authenticated;
