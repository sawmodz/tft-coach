<div align="center">

<img src="resources/icon.png" width="96" alt="TFT Coach" />

# TFT Coach

**Ton coach TFT personnel, propulsé par Claude.**
Il analyse tes parties MetaTFT, te fixe des objectifs clairs et te suit jusqu’à ton rang cible.

[Télécharger pour Windows](https://github.com/sawmodz/tft-coach/releases/latest) · [English](#english)

<img src="docs/screenshots/home.png" alt="Accueil de TFT Coach" width="860" />

</div>

## Ce que fait l’app

- **Un bilan de départ.** Le coach lit tes dernières parties, repère ce qui te coûte le plus de LP et te donne **3 axes de travail au maximum**, chacun mesurable (ex. « Niveau 6 au 3-2 »).
- **Un débrief après chaque partie, coup par coup.** D’abord tes axes, vérifiés avec les vrais chiffres de la partie (✅ / ❌). Puis la partie est rejouée round par round, comme une analyse de partie d’échecs : ton plateau, ton banc, ta boutique et ta place dans le lobby, et une note du coach sur chaque round (brillant, meilleur coup, imprécision, erreur, gaffe…) avec le meilleur coup quand ce n’était pas le cas. Chaque note dit ce que ton choix t’a rapporté et ce qu’il t’a coûté, et un bouton « Pourquoi ? » explique la loi du jeu qui est derrière.
- **Toi et le 1er.** Sur chaque partie, tes PV, ton niveau et ton or, round après round, à côté de ceux du joueur qui a gagné (ou du 2e si c’est toi). Tu vois où vos parties se séparent, et le débrief explique ce que le 1er a fait autrement.
- **Les lois du jeu.** Cinq idées qui expliquent toutes les règles (tes PV, c’est ton temps ; l’or ne vaut que ce qu’il achète…), en tête de la page des cours.
- **Des axes suivis sur chaque partie.** L’app mesure tes axes chiffrés sur toutes tes parties, même celles que tu ne débriefes pas. Un axe réussi 4 fois sur tes 5 dernières parties est validé automatiquement, et le coach en fixe un nouveau.
- **Entre les parties.** L’app importe tes parties toute seule quelques minutes après chaque partie et te notifie du résultat de tes axes. Quand le client LoL est ouvert, un **mini coach** affiche tes axes et la checklist de ton cours en cours ; il se range pendant la partie. Fermer la fenêtre laisse TFT Coach dans la zone de notification.
- **10 cours, dans l’ordre.** Économie, niveaux, PV, rolldowns, objets, compos, flex, placement, fin de partie, mental. Chaque cours s’appuie sur tes propres parties et se termine par un quiz.
- **Des sessions de review.** Le coach rejoue une partie round par round avec toi, te pose des questions et répond aux tiennes.
- **Ta progression.** Placements, % de top 4, historique du rang, bilan toutes les ~10 parties, et un conseil de pause après 3 bottom 4 d’affilée.

<p align="center">
  <img src="docs/screenshots/game.png" alt="Débrief d’une partie" width="420" />
  <img src="docs/screenshots/review.png" alt="Session de review" width="420" />
</p>

## Installation

1. Télécharge **`TFT-Coach-Setup-x.y.z.exe`** depuis la [dernière release](https://github.com/sawmodz/tft-coach/releases/latest) et lance-le.
2. Windows peut afficher « Windows a protégé votre ordinateur » : l’app n’est pas signée (un certificat coûte cher pour un projet gratuit). Clique sur **Informations complémentaires → Exécuter quand même**.
3. Au premier lancement : ton Riot ID et ton serveur, ta clé API Claude, ton objectif. C’est tout.

L’app se met à jour toute seule.

### Pour de meilleures analyses

Lance l’app **MetaTFT** pendant tes parties. Elle enregistre le déroulé round par round (or, niveau, rolls, boutiques, boards) : sans elle, le coach ne voit que la fin de partie.

## Ta clé API Claude

Chaque joueur utilise **sa propre clé** : crée-la sur [platform.claude.com](https://platform.claude.com/keys/api-keys) (il faut quelques dollars de crédit).

- La clé reste sur ton PC, chiffrée par Windows. Elle n’est envoyée qu’à l’API d’Anthropic.
- Coût indicatif avec le modèle Claude Opus 5.5 (réglage « Profondeur d’analyse » par défaut) :

| Action | Coût approximatif |
|---|---|
| Débrief d’une partie (revue coup par coup) | ~0,40 $ (~0,15 $ sans données round par round) |
| Bilan (départ, puis toutes les ~10 parties) | ~0,40 $ |
| Cours + quiz | ~0,25 $ |
| Session de review | ~1 $ |

L’app affiche le coût estimé avant chaque action, puis le coût réel. Une analyse en cours peut être annulée (ce qui a déjà été généré reste facturé).

**Choix du modèle** (Réglages) : *Opus partout* (par défaut), *Mixte* (Claude Sonnet 5.5 pour les débriefs, cours et reviews, Opus pour les bilans) ou *Sonnet partout*. Sonnet coûte environ deux fois moins cher, pour des analyses un peu moins fines.

**Repli automatique :** si Claude Opus 5.5 refuse une demande pour une raison de sécurité, l’API d’Anthropic peut faire répondre un autre modèle Claude à sa place.

## Vie privée

- Tout est stocké en local, dans `%APPDATA%\TFT Coach\data` (bouton « Ouvrir le dossier » dans les Réglages).
- Pour savoir quand une partie se termine, l’app regarde si le client LoL ou une partie sont lancés (liste des programmes de Windows). Elle ne lit rien d’autre et ne touche pas au jeu. Elle arrête de regarder si tu désactives l’import automatique et le mini coach dans les Réglages.
- Ce qui part chez Anthropic : le résumé de tes parties et ton dossier de progression, rien d’autre.
- Aucune télémétrie, aucun compte à créer.

## Limites

- Les données viennent de MetaTFT, via des adresses publiques mais **non documentées** : si MetaTFT les change, l’import peut casser le temps d’une mise à jour.
- Parties classées et normales (pas de Double Up). Windows uniquement.

## Développement

Prérequis : Node.js 22.

```bash
npm install
npm run dev        # l’app avec rechargement à chaud
npm run ui         # l’interface seule dans un navigateur, avec des données de démo (http://127.0.0.1:5199)
npm run typecheck
npm test           # tests de la logique (axes, lecture MetaTFT, stockage)
npm run dist       # construit l’installateur dans dist/
```

Stack : Electron, React 19, TypeScript, Tailwind CSS 4, electron-vite, SDK `@anthropic-ai/sdk`.

```
src/
  main/        processus principal : lecture MetaTFT, stockage local, appels à Claude
    coach/     prompts et logique du coach (débrief, bilan, cours, review)
  preload/     pont sécurisé entre l’interface et le processus principal
  renderer/    interface React (pages, composants, traductions FR/EN)
  shared/      types, programme des cours, calcul des axes mesurables
```

**Releases :** chaque push sur `main` lance [le workflow de release](.github/workflows/release.yml) (types, tests, build), qui publie la version `0.1.<n>` en **pré-release** : seules les apps qui ont coché « Versions bêta » la reçoivent. Le workflow [Promote](.github/workflows/promote.yml) (Actions → Promote → Run workflow) la passe en version stable, et toutes les apps installées se mettent à jour.

Les contributions sont les bienvenues : ouvre une issue ou une pull request.

## Crédits

- Données de partie : [MetaTFT](https://www.metatft.com). TFT Coach n’est pas affilié à MetaTFT.
- Analyses : [Claude](https://www.anthropic.com/claude), par Anthropic.

TFT Coach isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

Licence [MIT](LICENSE).

---

<a id="english"></a>

## English

**Your personal TFT coach, powered by Claude.** It reviews your MetaTFT games, sets clear goals and follows you all the way to your target rank. The app is available in French and English.

**Features**

- **Initial assessment:** the coach reads your recent games and gives you **up to 3 measurable focus points** (e.g. “Level 6 at 3-2”).
- **A move-by-move debrief after every game:** your focus points first, checked against the game’s real numbers, then the game replayed round by round like a chess game review, with a coach rating on every round (brilliant, best, inaccuracy, mistake, blunder…) and the better move. Each note says what your choice got you and what it cost, and a “Why?” button explains the law of the game behind it.
- **You vs the winner:** on every game, your HP, level and gold round by round next to the winner’s (or the 2nd’s if you won). You see where your games split, and the debrief explains what the winner did differently.
- **The laws of the game:** five ideas behind every rule (HP is time, gold is only worth what it buys…), at the top of the lessons page.
- **Focus points tracked on every game:** the app measures your focus points on all your games, even the ones you don’t debrief. Pass one in 4 of your last 5 games and it is validated automatically; the coach then sets the next one.
- **Between games:** the app imports your games on its own a few minutes after each game and notifies you of your focus results. While the LoL client is open, a **mini coach** shows your focus points and your current lesson’s checklist; it hides during the game. Closing the window keeps TFT Coach in the notification area.
- **10 lessons, in order,** built on your own games, each ending with a quiz.
- **Review sessions:** the coach replays a game round by round with you and answers your questions.
- **Progress tracking:** placements, top 4 rate, rank history, a check-in every ~10 games, and a break reminder after 3 bottom 4s in a row.

**Install:** download `TFT-Coach-Setup-x.y.z.exe` from the [latest release](https://github.com/sawmodz/tft-coach/releases/latest). The app is not code-signed, so Windows SmartScreen may warn you: click **More info → Run anyway**. It updates itself. For round-by-round analysis, run the **MetaTFT** app while you play.

**Your Claude API key:** every player brings their own key from [platform.claude.com](https://platform.claude.com/keys/api-keys). It stays on your PC, encrypted by Windows, and is only sent to Anthropic’s API. Rough costs with Claude Opus 5.5: ~$0.40 per debrief, ~$0.40 per assessment, ~$0.25 per lesson, ~$1 per review session. The app shows the estimate before each action, and a running analysis can be cancelled (what was already generated is still billed). In Settings you can pick *Opus everywhere* (default), *Mixed* (Claude Sonnet 5.5 for debriefs, lessons and reviews, Opus for progress reviews) or *Sonnet everywhere*, which costs about half as much. If Claude Opus 5.5 declines a request for safety reasons, Anthropic’s API may have another Claude model answer instead.

**Privacy:** everything is stored locally in `%APPDATA%\TFT Coach\data`. Only your game summaries and progress file are sent to Anthropic. To know when a game ends, the app checks whether the LoL client or a game is running (Windows process list); it reads nothing else and never touches the game, and it stops checking if you turn off automatic import and the mini coach in Settings. No telemetry, no account.

**Limits:** game data comes from public but **undocumented** MetaTFT endpoints, which may change. Ranked and normal games only (no Double Up). Windows only.

**Development:** see the commands above (`npm run dev`, `npm run ui`, `npm test`, `npm run dist`). Every push to `main` publishes a beta (GitHub pre-release) that only apps with “Beta versions” enabled receive; the **Promote** workflow turns it into the stable release for everyone.

Game data: [MetaTFT](https://www.metatft.com) (not affiliated). Analysis: [Claude](https://www.anthropic.com/claude) by Anthropic. TFT Coach isn't endorsed by Riot Games. [MIT](LICENSE) license.
