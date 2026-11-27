import { UNIT } from '@photoprint/shared';

/**
 * Application-wide identity and defaults that are neither physical constants nor
 * editor behaviour.
 *
 * @module config/appConfig
 */

export const APP_INFO = Object.freeze({
  name: 'PhotoPrint Studio',
  shortName: 'PhotoPrint',
  version: '1.0.0',
  tagline: 'Exact-size passport photo sheets, printed right.',
});

export const DEFAULT_PROJECT_NAME = 'Untitled sheet';

/** Persistence keys — one namespace so a rename cannot silently orphan data. */
export const STORAGE_KEYS = Object.freeze({
  settings: 'photoprint.settings',
  indexedDb: 'photoprint-projects',
  projectsStore: 'photoprint.projects',
  lastProjectId: 'photoprint.lastProjectId',
});

export const DEFAULT_PREFERENCES = Object.freeze({
  unit: UNIT.MM,
});
