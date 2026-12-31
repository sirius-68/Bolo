# Putting getit on Google Play

## Before you open the account
- **Take an organisation account, not a personal one, if you have a company.** Google shows a trader's contact details on the store page: for a personal account that includes your home address and phone number. A new personal account also has to run a test with real people before it may publish.
- An organisation account asks for a D-U-N-S number (free, can take some weeks) and a website.
- The app's ID is `cm.bolo.app`. It can never change once the app is published. To change it, do it before the first upload.

## The first upload
1. Make the signing key (`docs/SIGNING.md`). Without it no file for Google Play is made.
2. GitHub → Actions → Android → Run workflow (leave "release" off unless you also want the download on GitHub). Take the `getit-google-play` file (`.aab`) from the run.
3. In Play App Signing choose **"use my own key"** and give it the same key. Then people who installed getit from the website get their updates from Google Play too. If Google makes its own key, they would have to uninstall first.

## Links Google asks for
Only once `legal/details.json` says ready:
- Privacy policy: `https://sirius-68.github.io/Bolo/legal/privacy.html`
- Account deletion: `https://sirius-68.github.io/Bolo/legal/delete-account.html`

## Test account for the reviewers
Sign-in is by a code, so reviewers can't get in without help. Give them an email address whose inbox you share with them, or a fixed test code (Supabase → Authentication → test numbers). Say where it goes: App content → App access.

## Data safety form
Encrypted on the way: yes. People can ask for deletion: yes. Sold or shared for ads: no.

| Google's word | Collected | Why |
| --- | --- | --- |
| Name, email address, phone number | yes | account |
| User IDs | yes | account |
| Approximate and precise location | yes, optional | finding who is near; showing the worker on the way |
| Messages, photos, files | yes | chats and photos of the job |
| Other user content (requests, offers, reviews) | yes | the service itself |
| Other info (ID photo, deleted after the check) | yes, optional | blue tick; safety |
| Crash logs, diagnostics | yes | fixing problems |
| Device or other IDs (notification address) | yes | pop-ups |
| Money, contacts, calendar, health, browsing, installed apps | no | |

## Other questions
- **Full-screen pop-up** (`USE_FULL_SCREEN_INTENT`): yes, for incoming calls between people who booked or chat.
- **Location in the background:** no. It is read only while the app is open.
- **Audience:** 18 and over. **Ads:** none.
- **Content rating:** people talk to each other, share their position with the person they booked, and can report and block.
- **Payments:** none in the app. People pay each other for work in real life, which doesn't need Google's billing. Selling getit Pro in the app would.

## Store texts
**English**
- Name: `getit: find local workers`
- Short: `Say what you need. Get prices from workers near you, and book in minutes.`
- Long:

> Need a plumber, a cleaner, a tutor, a photographer? Say it or type it, and getit asks the right people near you.
>
> • Get prices from workers nearby and compare them
> • Let the getit agent pick the best offer within your budget, or choose yourself
> • Chat and call in the app: your number stays private
> • See your worker on the map when they are on the way
> • Pay them directly. getit takes no share
>
> Good at something? Offer your skill, choose how far you go, and get requests from people around you.

**Français**
- Nom : `getit : des pros près de vous`
- Court : `Dites ce qu’il vous faut. Recevez des prix de pros près de vous et réservez.`
- Long :

> Besoin d’un plombier, d’un ménage, d’un prof, d’un photographe ? Dites-le ou écrivez-le : getit demande aux bonnes personnes près de vous.
>
> • Recevez les prix de pros proches et comparez-les
> • Laissez l’agent getit choisir la meilleure offre dans votre budget, ou choisissez vous-même
> • Écrivez et appelez dans l’application : votre numéro reste privé
> • Suivez votre pro sur la carte quand il est en route
> • Payez-le directement. getit ne prend aucune part
>
> Vous savez faire quelque chose ? Proposez votre métier, choisissez jusqu’où vous allez et recevez des demandes autour de vous.

## Countries
The app works in every country. Choose the European countries, the United States and Cameroon in Play Console → Production → Countries.
