import {validateCatalog} from './model.js';

export async function loadCatalog() {
    return validateCatalog(await import('./fixtures.js'));
}
