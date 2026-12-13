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
- **Un débrief après chaque partie, coup par coup.** D’abord tes axes, vérifiés avec les vrais chiffres de la partie (✅ / ❌). Puis la partie est rejouée round par round, comme une analyse de partie d’échecs : ton plateau, ton banc, ta boutique et ta place dans le lobby, et une note du coach sur chaque round (brillant, meilleur coup, imprécision, erreur, gaffe…) avec le meilleur coup quand ce n’était pas le cas.
- **Des axes qui évoluent.** Un axe réussi régulièrement est validé, et le coach passe au suivant.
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

L’app affiche le coût estimé avant chaque action, puis le coût réel.

**Repli automatique :** si Claude Opus 5.5 refuse une demande pour une raison de sécurité, l’API d’Anthropic peut faire répondre un autre modèle Claude à sa place.

## Vie privée

- Tout est stocké en local, dans `%APPDATA%\TFT Coach\data` (bouton « Ouvrir le dossier » dans les Réglages).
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

**Releases :** chaque push sur `main` lance [le workflow de release](.github/workflows/release.yml), qui publie la version `0.1.<n>` sur GitHub. Les apps installées la téléchargent toutes seules.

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
- **A move-by-move debrief after every game:** your focus points first, checked against the game’s real numbers, then the game replayed round by round like a chess game review, with a coach rating on every round (brilliant, best, inaccuracy, mistake, blunder…) and the better move.
- **Focus points that evolve:** once you hit one consistently, it is validated and the next one comes in.
- **10 lessons, in order,** built on your own games, each ending with a quiz.
- **Review sessions:** the coach replays a game round by round with you and answers your questions.
- **Progress tracking:** placements, top 4 rate, rank history, a check-in every ~10 games, and a break reminder after 3 bottom 4s in a row.

**Install:** download `TFT-Coach-Setup-x.y.z.exe` from the [latest release](https://github.com/sawmodz/tft-coach/releases/latest). The app is not code-signed, so Windows SmartScreen may warn you: click **More info → Run anyway**. It updates itself. For round-by-round analysis, run the **MetaTFT** app while you play.

**Your Claude API key:** every player brings their own key from [platform.claude.com](https://platform.claude.com/keys/api-keys). It stays on your PC, encrypted by Windows, and is only sent to Anthropic’s API. Rough costs with Claude Opus 5.5: ~$0.40 per debrief, ~$0.40 per assessment, ~$0.25 per lesson, ~$1 per review session. The app shows the estimate before each action. If Claude Opus 5.5 declines a request for safety reasons, Anthropic’s API may have another Claude model answer instead.

**Privacy:** everything is stored locally in `%APPDATA%\TFT Coach\data`. Only your game summaries and progress file are sent to Anthropic. No telemetry, no account.

**Limits:** game data comes from public but **undocumented** MetaTFT endpoints, which may change. Ranked and normal games only (no Double Up). Windows only.

**Development:** see the commands above (`npm run dev`, `npm run ui`, `npm run dist`). Every push to `main` publishes a new release through GitHub Actions.

Game data: [MetaTFT](https://www.metatft.com) (not affiliated). Analysis: [Claude](https://www.anthropic.com/claude) by Anthropic. TFT Coach isn't endorsed by Riot Games. [MIT](LICENSE) license.
