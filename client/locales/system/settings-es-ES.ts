import type { LocaleResource } from '@nocobase/i18n';
import type settingsEnUS from './settings-en-US.js';

// The template's Settings copy (client/locales/system/settings-en-US.ts) in es-ES.
const settings: LocaleResource<typeof settingsEnUS> = {
  defaultAccess: { title: 'Ámbitos de datos predeterminados' },
  listChanged: 'La lista ha cambiado. Vuelva a intentarlo.',
  setup: {
    title: 'Requisitos previos de la función',
    checking: 'Comprobando la configuración actual…',
    checkAgain: 'Volver a comprobar',
    ready: 'Los requisitos comprobados están listos.',
    missing: 'Revisa los elementos de configuración siguientes.',
    manageMembers: 'Gestionar miembros',
    manageMembersFor: 'Gestionar los miembros de {{role}}',
    unavailable: 'No se puede comprobar ahora. Inténtalo de nuevo.',
    signIn:
      'Tu sesión ha caducado. Vuelve a iniciar sesión para comprobar la configuración.',
    forbidden:
      'No tienes acceso para comprobar esta configuración. Contacta con un administrador.',
    invalid:
      'No se ha podido verificar este requisito. Pide a quien mantiene la aplicación que revise su configuración.',
  },
  permissionManagement: 'Gestión de permisos',

  identityConflict: 'Este correo o nombre de usuario ya está en uso.',
  signInAgain: 'Volver a iniciar sesión',

  title: 'Configuración del sistema',
  back: 'Volver',
  navigation: 'Navegación de la configuración',
  personal: {
    title: 'Configuración personal',
    navigation: 'Navegación de la configuración personal',
    empty: 'Aún no hay configuración personal.',
    appearance: {
      title: 'Preferencias',
      description:
        'Las mismas opciones que Idioma y Tema en el menú de la cuenta; se aplican a usted en este navegador.',
      pageDescription:
        'Elija su idioma de interfaz, modo de color y tema. Los cambios se aplican solo a su cuenta.',
      languageSection: 'Idioma',
      language: 'Idioma de la interfaz',
      appearanceSection: 'Modo de color y tema',
      preset: 'Tema',
    },
  },
  home: {
    empty: 'Todavía no tiene ninguna configuración disponible.',
  },
  permissionManagementDescription:
    'Define qué puede abrir y hacer cada rol, y qué datos puede ver.',
  users: 'Usuarios',
  roles: 'Roles y permisos',

  newUser: 'Nuevo usuario',

  newRole: 'Nuevo rol',
  editRole: 'Editar rol',
  name: 'Nombre',

  enabled: 'Habilitado',
  disabled: 'Deshabilitado',

  cancel: 'Cancelar',
  saving: 'Guardando…',
  confirm: 'Confirmar',

  discardTitle: '¿Descartar los cambios?',
  discardHint: 'Se perderán los cambios sin guardar.',
  failed: 'No se ha podido completar la solicitud. Inténtalo de nuevo.',
  invalidRequest:
    'Algunos valores no son válidos. Revisa lo introducido o los filtros e inténtalo de nuevo.',
  retry: 'Reintentar',
  loading: 'Cargando',
  denied: 'No tienes acceso. Ponte en contacto con un administrador.',
  missing: 'Este registro no existe o se ha eliminado.',
  conflict:
    'La solicitud entra en conflicto con los datos actuales. Revisa la versión más reciente antes de volver a intentarlo.',
  sessionEnded: 'Tu sesión ha finalizado. Vuelve a iniciar sesión.',

  access: 'Acceso',

  open: 'Abrir la configuración del sistema',
  leave: 'Salir de la configuración del sistema',
  search: 'Buscar en la configuración',
  clearSearch: 'Borrar búsqueda',
  noMatches: 'No hay ajustes que coincidan',
};

export default settings;
