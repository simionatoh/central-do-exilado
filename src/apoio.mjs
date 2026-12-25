// Apoio voluntario (donate) ao projeto: Pix direto do SimionatoH,
// sem intermediario descontando uma parte. O app continua gratis
// para todo mundo, sem funcao paga e sem vantagem no jogo — apoiar
// e so para quem quiser ajudar a manter o Central do Exilado.
//
// Chave aleatoria do Hugo (Nubank), publica por decisao dele:
// vai dentro do app distribuido para quem quiser apoiar. So nome
// e chave aleatoria aparecem no painel — nada de CPF, telefone
// ou outro dado pessoal. O QR em src/apoio-qr.png carrega o
// mesmo payload do QR do Nubank dele (conferido por decodificacao).
export const APOIO_NOME = 'Hugo Simionato';
export const APOIO_DESTINO = 'd1368558-bf41-4b70-94a4-44216efcffcd';

// Chave utilizavel? Placeholder (null, vazio ou texto de exemplo)
// nao conta — melhor "em breve" do que chave errada na tela.
export function apoioDisponivel(destino = APOIO_DESTINO) {
  if (typeof destino !== 'string') return false;
  const texto = destino.trim();
  if (!texto) return false;
  if (/placeholder|exemplo|sua-chave/i.test(texto)) return false;
  return true;
}
