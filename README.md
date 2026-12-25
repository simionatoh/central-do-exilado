# Central do Exilado

Companheiro para **Path of Exile 2** em português: acompanha o lucro do
seu baú, ajuda a montar e comparar builds, guia a campanha e explica os
farms da liga — tudo numa janela só, feita para quem está começando e
para quem já joga há tempo.

> ⚠️ **Versão beta.** O app está em teste com um grupo pequeno de
> jogadores. Pode ter bug, tradução faltando e coisa mudando de lugar
> entre uma versão e outra. Achou algo estranho? Conta pra gente nas
> [Issues](../../issues) deste repositório.

<!-- Prints: trocar pelos arquivos reais em docs/prints/ antes de publicar
![Visão Geral](docs/prints/visao-geral.png)
![Baú](docs/prints/bau.png)
![Builds — árvore de passivas](docs/prints/builds-arvore.png)
![Meu equipamento](docs/prints/meu-equipamento.png)
![Dicas de Farm](docs/prints/dicas-de-farm.png)
-->

## O que ele faz

- **Visão Geral** — quanto você lucrou hoje, na semana e no mês em
  Orbe Exaltado, Orbe do Caos e Orbe Divino, com relatório detalhado.
- **Baú** — lê a aba de moedas do seu baú com um toque de tecla e anota
  sozinho; você só joga, o app faz a conta do que entrou e saiu.
- **Dicas de Farm** — cada mecânica da liga explicada do zero: primeiro
  passo, como repetir, o que dropa e por onde começar conforme seu objetivo.
- **Builds** — escolha classe, ascendência, arma e nível e o app monta a
  árvore de passivas para você, ponto a ponto, seguindo guias de
  referência. Também importa build de Path of Building, pobb.in, Maxroll,
  Mobalytics e poe.ninja.
- **Meu equipamento** — capture suas peças equipadas e compare com a build
  que você está seguindo: o que está igual, o que está abaixo e o que
  corrigir primeiro, com suas resistências na tela.
- **Guia da Campanha** — o que é obrigatório pegar em cada ato e o que dá
  para deixar para depois, com checklist marcável.
- **Preço rápido** — passe o mouse num item do jogo e veja a mediana dos
  anúncios da liga sem sair da tela.

Tudo em **português** por padrão (dá para trocar para inglês em
Configurações), separado por liga, acompanhando o tema claro/escuro do
seu computador.

## Como baixar e instalar

1. Abra a página de **[Releases](../../releases)** deste repositório.
2. Na versão mais recente, baixe **`Central-do-Exilado-Setup-....exe`**.
3. Clique duas vezes no arquivo baixado e siga o instalador.
   Ele instala só para o seu usuário, **sem pedir senha de administrador**,
   e cria atalho na área de trabalho e no menu Iniciar.
4. Abra o **Central do Exilado** pelo atalho e jogue.

Prefere não instalar? Na mesma Release tem o **zip portátil**: extraia
numa pasta qualquer e abra o `Central do Exilado.exe` de dentro dela.

**Requisitos:** Windows 10 ou 11 (64 bits) e internet na primeira
utilização de cada parte (a árvore de passivas e as imagens de itens são
baixadas uma vez e ficam em cache). Para a leitura do baú funcionar bem,
jogue em **janela sem borda** (borderless) — em tela cheia exclusiva a
captura pode vir preta.

### O Windows mostrou um aviso azul ("O Windows protegeu seu PC")

Isso é o **SmartScreen** do Windows. Como o Central do Exilado é um app
independente em beta, ele ainda não tem a assinatura digital paga que
empresas grandes usam, então o Windows estranha o instalador na primeira
vez. Para instalar mesmo assim:

1. Na tela azul, clique em **"Mais informações"**.
2. Clique em **"Executar assim mesmo"**.
3. Siga o instalador normalmente.

Isso só acontece na primeira instalação de cada versão. Se preferir,
baixe o zip portátil da mesma Release — ele não passa pelo instalador.

## Atalhos (com o jogo aberto)

| Tecla | O que faz |
|---|---|
| **F7** | Lê a aba de moedas do baú aberto e salva a leitura na liga ativa. |
| **F8** | Com o mouse sobre uma peça equipada, salva a peça em **Meu equipamento**. |
| **Alt+E** | Com o mouse sobre um item, mostra o preço mediano dele na liga. |
| **Alt+Q** | Com o mouse sobre uma arma, mostra o DPS dela: geral, físico e elemental. |

## Privacidade

- A leitura do baú captura a tela **só no momento em que você aperta
  F7**, interpreta os números **na memória** e descarta a imagem em
  seguida. **Nenhum print é salvo em disco nem enviado para lugar nenhum.**
- Seus dados (leituras do baú, lucro, equipamento, marcações) ficam
  **só no seu computador**, na pasta do app. Desinstalar não apaga seus
  dados; reinstalar encontra tudo como estava.
- O app **não pede sua senha, não usa cookie da sua conta** e não acessa
  seu personagem. Ele só consulta páginas públicas: a lista de ligas e os
  preços no site oficial de comércio, a árvore de passivas pública da
  GGG e o catálogo público de itens/gemas — sempre para mostrar na tela,
  nada seu sai do PC nessas consultas.
- Cache baixado e histórico de build importada parados há 3 dias são
  apagados sozinhos para o app ficar leve. Seu baú e seu lucro, nunca.

## Créditos e fontes

- Árvore de passivas e arte de classes: export público oficial da
  **Grinding Gear Games** (`grindinggear/poe2-skilltree-export`),
  baixado em runtime e cacheado localmente.
- Dados e imagens de itens/gemas: **RePoE** (export público dos dados do
  jogo), também baixados em runtime.
- Builds de referência: guias públicos dos respectivos autores, sempre
  creditados dentro do app, no botão **Fontes** de cada tela.
- Traduções: notas oficiais da GGG em português e a forma mais usada pela
  comunidade brasileira.

## Aviso

O Central do Exilado é um **app de fã, feito por jogador, sem afiliação
com a Grinding Gear Games**. Path of Exile 2 e todo o conteúdo do jogo
pertencem à Grinding Gear Games. Este app não automatiza jogadas, não
mexe no cliente do jogo e não acessa sua conta: ele lê a tela quando você
aperta a tecla e organiza a informação para você.

---

© SimionatoH — Central do Exilado. Todos os direitos reservados.
