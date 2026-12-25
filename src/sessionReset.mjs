// Reset das abas Builds e Meu equipamento a cada abertura do app
// (decisao do usuario): as duas abas comecam zeradas e limpas, sem
// historico — a pessoa cola o link/codigo ou procura a build de novo
// do zero. Dentro da mesma sessao, trocar de aba e voltar mantem o
// que foi feito: o estado vive so em memoria (estes objetos), nunca
// em localStorage. Fechou o app, acabou.
//
// Baú, Visao Geral e Guia da Campanha NAO entram aqui: leituras,
// lucro e checklist continuam persistindo, assim como liga ativa,
// idioma, tema e configuracoes.

import {
  ACTIVE_BUILD_GEAR_KEY, ACTIVE_BUILD_USED_KEY, COMPARE_BUILD_KEY,
  MY_GEAR_STORAGE_KEY,
} from './myGearLogic.mjs';
import { PENDING_CHARACTER_NAME_KEY } from './importSources.mjs';

// Chave antiga do estado da aba Builds (versoes anteriores guardavam
// selecao, codigo importado e progresso). Nao e mais escrita; so
// apagada na abertura.
export const BUILD_TAB_STORAGE_KEY = 'poe-tracker:build-validator:v1';

// Tudo que versoes anteriores guardavam das abas Builds e Meu
// equipamento. Na abertura, sai tudo — uma vez, silencioso — para as
// abas abrirem limpas e nenhum historico antigo ressuscitar.
export const SESSION_ONLY_STORAGE_KEYS = [
  BUILD_TAB_STORAGE_KEY,
  MY_GEAR_STORAGE_KEY,
  ACTIVE_BUILD_GEAR_KEY,
  ACTIVE_BUILD_USED_KEY,
  COMPARE_BUILD_KEY,
  PENDING_CHARACTER_NAME_KEY,
];

// Apaga so as chaves das duas abas resetaveis. Bau/lucro, checklist
// da campanha, liga, idioma e configuracoes nunca sao tocados.
export function purgeSessionOnlyStorage(storage) {
  if (!storage) return 0;
  let removed = 0;
  for (const key of SESSION_ONLY_STORAGE_KEYS) {
    try {
      if (storage.getItem(key) !== null) removed += 1;
      storage.removeItem(key);
    } catch (e) { /* limpeza nunca impede abrir o app */ }
  }
  return removed;
}

// Estado da sessao (memoria): sobrevive a trocar de aba e voltar,
// morre ao fechar o app. Comeca null = aba limpa.
export const buildTabSession = { current: null };
export const myGearTabSession = { current: null };
// Build ativa da aba Builds para o "Comparar com a build da aba
// Builds" do Meu equipamento: so da sessao, escrita pela aba Builds
// e lida so no clique explicito.
export const activeBuildGearSession = { current: null };
