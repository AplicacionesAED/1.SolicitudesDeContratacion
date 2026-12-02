// Árbol de navegación real de Solicitudes Indirectos -- ÚNICA fuente de
// verdad, consumida tanto por `AppShell.jsx` (arma el sidebar, filtrando
// cada item por `permiso`/`soloAdmin`) como por `RolDetallePage.jsx` (arma
// el árbol de checkboxes "módulo padre + sub-ítems" para configurar acceso
// por rol). Antes cada archivo tenía su propia copia de la estructura --
// agregar un módulo nuevo obligaba a tocar los dos y mantenerlos en sync a
// mano. Ahora agregar un módulo (o un item a uno existente) acá alcanza:
// aparece automáticamente en el sidebar (si el usuario tiene el permiso) Y
// en el editor de Roles (como un checkbox más, sin escribir código nuevo).
//
// 2026-09-02 (pedido explícito): cada item que controla una pantalla real
// declara `permiso` -- si el rol/usuario no lo tiene, el item NO aparece en
// el sidebar (no solo deshabilitado) y la ruta correspondiente en App.jsx
// debe estar protegida con el mismo slug. Un módulo entero (ej.
// "Solicitudes Directas") se oculta del sidebar si NINGUNO de sus items
// tiene el permiso concedido -- ver AppShell.jsx. Un item sin `permiso` (ej.
// uno gateado por `soloAdmin` en cambio) no aparece
// en el editor de Roles -- no hay nada que configurar por rol, ADMIN
// siempre lo ve, nadie más lo ve nunca.
import { Building2, ClipboardCheck, FileSignature, FileText, Home, SlidersHorizontal } from 'lucide-react';

const ICON_SIZE = 16;
const ICON_STROKE_WIDTH = 1.75;

function IconSolicitudesIndirectas() {
  return <FileText size={ICON_SIZE} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />;
}

function IconSolicitudesDirectas() {
  return <FileSignature size={ICON_SIZE} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />;
}

function IconTerceros() {
  return <Building2 size={ICON_SIZE} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />;
}

function IconEvaluaciones() {
  return <ClipboardCheck size={ICON_SIZE} strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />;
}

// `directo`: el grupo es UNA sola entrada del menu (va directo a su primer item, sin desplegable). Un item `sinMenu` (sin
// `to`) no es una entrada del menu: solo existe para que su permiso se configure por rol en este mismo arbol -- "Nueva
// solicitud" se abre desde el boton del listado.
export const NAV_GROUPS = [
  {
    title: 'Solicitudes Directas',
    icon: IconSolicitudesDirectas,
    directo: true,
    items: [
      { label: 'Todas las solicitudes', to: '/solicitudes-directas', permiso: 'ver_solicitudes_directas' },
      { label: 'Nueva solicitud', permiso: 'crear_solicitudes_directas', sinMenu: true },
    ],
  },
  {
    title: 'Solicitudes Indirectas',
    icon: IconSolicitudesIndirectas,
    directo: true,
    items: [
      { label: 'Todas las solicitudes', to: '/solicitudes-indirectas', permiso: 'ver_solicitudes_indirectas' },
      { label: 'Nueva solicitud', permiso: 'crear_solicitudes_indirectas', sinMenu: true },
    ],
  },
  {
    title: 'Terceros',
    icon: IconTerceros,
    items: [
      { label: 'Directorio', to: '/terceros', permiso: 'ver_terceros' },
      { label: 'Especialidades', to: '/terceros/especialidades', permiso: 'ver_especialidades' },
    ],
  },
  // Evaluaciones de contratistas (unificación con la app Evaluaciones, 2026-12-02). Los ítems `sinMenu` solo existen para
  // configurar el permiso por rol.
  {
    title: 'Evaluaciones',
    icon: IconEvaluaciones,
    items: [
      { label: 'Ver evaluaciones', to: '/evaluaciones', permiso: 'ver_evaluaciones' },
      { label: 'Registrar evaluaciones', permiso: 'registrar_evaluaciones', sinMenu: true },
      { label: 'Editar evaluaciones finalizadas', permiso: 'editar_evaluaciones', sinMenu: true },
      { label: 'Anular evaluaciones', permiso: 'anular_evaluaciones', sinMenu: true },
      { label: 'Exportar el cuadro maestro', permiso: 'exportar_evaluaciones', sinMenu: true },
      { label: 'Importar evaluaciones', permiso: 'importar_evaluaciones', sinMenu: true },
      { label: 'Configurar formatos y parámetros', permiso: 'configurar_evaluaciones', sinMenu: true },
    ],
  },
];

// ── Menu lateral del rediseño (2026-12-02, mockups aprobados; mismo marco que SIGER y Evaluaciones) ──
// Lista plana en bloques. `bases`: rutas que encienden la entrada (y lo que cuelga de ellas). `destinos`: pantallas a las que
// lleva, en orden; la entrada va a la primera cuyo permiso tiene la persona y se oculta si no tiene ninguno (`soloAdmin`: solo
// administradores). Solicitudes Directas e Indirectas son UNA entrada: la categoria se elige dentro del listado. NAV_GROUPS
// (arriba) sigue siendo la fuente del arbol de permisos del editor de Roles.
export const MENU = [
  [
    { label: 'Inicio', bases: ['/'], destinos: [{ to: '/' }], icon: Home },
    {
      label: 'Solicitudes directas',
      bases: ['/solicitudes-directas'],
      icon: FileSignature,
      contador: 'DIRECTA',
      destinos: [{ to: '/solicitudes-directas', permiso: 'ver_solicitudes_directas' }],
    },
    {
      label: 'Solicitudes indirectas',
      bases: ['/solicitudes-indirectas'],
      icon: FileText,
      contador: 'INDIRECTA',
      destinos: [{ to: '/solicitudes-indirectas', permiso: 'ver_solicitudes_indirectas' }],
    },
    {
      label: 'Terceros',
      bases: ['/terceros'],
      icon: Building2,
      destinos: [
        { to: '/terceros', permiso: 'ver_terceros' },
        { to: '/terceros/especialidades', permiso: 'ver_especialidades' },
      ],
    },
    {
      label: 'Evaluaciones',
      bases: ['/evaluaciones'],
      icon: ClipboardCheck,
      destinos: [
        { to: '/evaluaciones', permiso: 'ver_evaluaciones' },
        { to: '/evaluaciones', permiso: 'registrar_evaluaciones' },
      ],
    },
  ],
  [
    {
      label: 'Configuración',
      bases: ['/configuracion'],
      icon: SlidersHorizontal,
      destinos: [
        { to: '/configuracion/usuarios', permiso: 'ver_usuarios' },
        { to: '/configuracion/roles', permiso: 'ver_roles' },
        { to: '/configuracion/frentes', soloAdmin: true },
        { to: '/configuracion/evaluaciones/formatos', permiso: 'configurar_evaluaciones' },
      ],
    },
  ],
];
