# Games in a post on X

Somebody posts `https://nimiq.space/play/slide`. X shows the picture of the game, and whoever presses it plays right there in the post: no title, no sign-in, no waiting. It is the same game as in the [Experience Hall](experience-hall.md), with the same rules, for everybody and without an account. [Big Bounce](addons/open-places.md) can do it as well. And `https://nimiq.space/play/arcade` is a whole room in a post, [with everybody who is in it](#nimiq-space-x-arcade).

| Part | Where |
|------|-------|
| The links, and which games can do it | [`server/src/hall/postLink.ts`](../server/src/hall/postLink.ts), shared with the client |
| The page that X reads | [`server/src/hall/postPages.ts`](../server/src/hall/postPages.ts) |
| The page that is played | [`client/play.html`](../client/play.html), [`client/src/post/entry.ts`](../client/src/post/entry.ts) |
| A game of the hall, and its run without a server | [`client/src/post/hall.ts`](../client/src/post/hall.ts), [`solo.ts`](../client/src/post/solo.ts), [`games.ts`](../client/src/post/games.ts) |
| Big Bounce, and its cloth without a server | [`client/src/post/bounce.ts`](../client/src/post/bounce.ts), [`bounceSolo.ts`](../client/src/post/bounceSolo.ts) |
| Sound, "How to play", how it looks | [`speaker.ts`](../client/src/post/speaker.ts), [`howTo.ts`](../client/src/post/howTo.ts), [`post.css`](../client/src/post/post.css) |
| The Arcade | [`arcade.ts`](../client/src/post/arcade.ts), [`arcade.css`](../client/src/post/arcade.css), [`cover.ts`](../client/src/post/cover.ts), and [`inPost.ts`](../client/src/post/inPost.ts), which the rest of the game asks |
| Around a game in the app of X | [`around.ts`](../client/src/post/around.ts), [`around.css`](../client/src/post/around.css), and the frame in [`play.html`](../client/play.html) |
| The pictures | `client/public/post-pictures/<game>.jpg` |
| Tests | `server/test/postPages.test.ts`, `client/src/post/solo.test.ts`, `bounceSolo.test.ts`, `inPost.test.ts`, `around.test.ts` |

## The addresses

- **`/play/<game>`** is what people post. It is a new layout every time.
- **`/play/<game>/<seed>-<points>`** is a challenge: the same layout as somebody else had, with their points to beat. **Challenge** at the end of a run makes one. For Big Bounce the points are tenths of a meter, and a challenge in the way to play without an end has `-infinite` behind it. Such points can have hundreds of digits, so the link has the first three: `k3v9x2a-320e15-infinite`.
- **`/play/arcade`** is the Arcade.
- **`/play.html?<game>`** and **`/play.html?<game>.<seed>-<points>`** are what X loads into the post. Nobody has to know them. X writes the part after the `?` anew and adds to it, so only characters that stay as they are may be in it. Until 0.18.4 there was a `/` in place of the dot, which came back as `%2F`; the page still reads that, because X keeps what it has read for a link.

The first three come from the game server, because X reads a page without running its scripts. People who open such a link are sent on to the page that is played. `play.html` is a file of the client, so a post with a game needs the game server only when X reads the link, never while somebody plays. The Arcade needs it all the time.

Slide, Hidden Path, Crossfire, The Long Run, The Vault, Paint Rush, Blend In and Big Bounce can be in a post. Color Call is played on the floor of a room, so it cannot. Skid and Overboard are not there yet: they would need a picture for the post.

## Which games are open

There is no switch of its own. A game has a page when everybody can play it without an account: **Guests** and the **Experience Hall** are on for everyone, and the game is as well. For Big Bounce it is **Guests**, and **Everyone** in Admin → Community → Games. Otherwise `/play/<game>` leads to the front page. The Arcade has a page while **Guests** is on for everyone and there is a game to play.

Switching a game off only stops new links from being read. X keeps what it has read for a link, and `play.html` is a plain file, so a post that is already out goes on working.

## What X needs

1. The page of the link says `twitter:card` = `player`, with `twitter:player` (an `https` address), its width and height, and `twitter:image`.
2. The page that is loaded allows it in a **header**: `Content-Security-Policy: frame-ancestors … https://x.com https://*.x.com …`. In a `<meta>` it does not count. The header is in three places that have to be the same, and a test compares them: `postPages.ts`, `vercel.json` and `client/vercel.json`. Only `/play.html` has it.

X puts the page into a frame with `allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox`. So there are no forms and no dialogs of the browser, and a link has to open a new tab.

**This is not documented by X any more, and can change any day.** What we know:

- On a computer the game is played inside the post (seen on 2027-01-01 with a post of ours). The frame is as wide as the post and has the shape that the page asks for, but is never taller than wide.
- X does not load our page directly. Between the post and the game is a page of X, `x.com/i/cards-frame/…`.
- The website of X has a switch, `responsive_web_card_player_allowlist_enabled`. When it is on, only YouTube and SoundCloud play inside a post, and everything else is a link. It was off for us.
- In the app on a phone, pressing it opens the page in a window of its own inside the app (seen on Android on 2027-01-01), with [the post over the lower part of it](#in-the-app-of-x-on-a-phone). Articles on X do not show it.

## What makes it feel like a part of the post

- The picture of the post stays until the first frame of the game, then it fades into it. About 390 kB are loaded in all.
- The game stands still until the first press, and that press is already the first move. Hidden Path and Blend In begin with watching, so there the first press only starts them.
- What to do is said in one line that goes with the first press. The keys are only mentioned after a click, because a browser does not give them to a frame earlier.
- Scrolled away, in another tab or after a click beside it, the game stops and waits. Slide has no clock, so it never stops.
- Sound begins with the first press, and one button turns it off.
- At the end: **Again** begins at once, **Challenge** opens a post on X with the link, **Nimiq Space** opens the front page, where everybody can play as a guest.

## In the app of X on a phone

The app opens the page in a window of its own, and lays the post over the lower part. On the phone this was measured on, the page is 788 pixels high. The post covers the lower 153 of them, and three round buttons above it end at 201. It can be pulled down, and then it covers 43 and the buttons end at 85, but it does not go away. Nothing tells the page about any of this: not its height, not `visualViewport`, and the safe area is wrong: it is the bar of the phone (48), and the page ends above that already. So `play.html` takes the lower 206 pixels as gone, and puts the whole game into a **frame** of the same page above them. In there every button is in view, in every game and also in the ones that are entered from the Arcade, because the frame is simply a smaller screen. It is the same as in a post on a computer.

- **X moves things in the page.** Whatever is `position: fixed` at the bottom is lifted to at least 192 pixels and stays there, also when the page moves it later. Seen in two screenshots; X does not document it. It leaves the frame and the picture alone. So what stands around the frame is `absolute`, measured from the top, and in a shadow root, where a script of X does not find it. Inside the frame nothing is touched.
- **Who gets the frame** is decided by the first script of `play.html`, before anything is drawn. A browser that says its name has all of the screen, and so have apps that we know. Everything else on a phone gets the frame: better a strip too many than a button nobody can press.
- **Open the full site** is between the frame and the buttons of X ([`around.ts`](../client/src/post/around.ts)). Nimiq Space would open below the post again, so it shows how to open it in a browser: the menu beside the address, right below. As long as that is open the page has the address `/`, because that is what the app hands to the browser. It also asks the phone to open the browser. Whether the app of X allows that is not known; where it does not, nothing happens. Links in the game to Nimiq Space lead to the same.
- **Bigger** is for whoever pulls the post down. The button lies where the post was, so until then nobody can see or press it, and a press on it is how the page knows. The game is 116 pixels higher from then on, until the page is loaded again. A game in which a life can be lost waits after that press, with its play button.
- On a screen lower than 640 pixels there is no room for these buttons, and below 520 the game has all of it.

The sizes come from one phone with Android. Others report 64 pixels for the buttons on an iPhone, and nobody has measured the post there. So an iPhone still gives away 230 and its safe area, and has no **Bigger**. To measure a phone, take a screenshot in the app: the picture behind the game fills the page, so its size says how high the page is.

## Big Bounce

It is the game of `addons/`, in the same closed frame as in Space. Where the server would be, `bounceSolo.ts` has the cloth of the server with one player on it, and answers the frame.

- It begins at once and in **Standard**, without the question how they want to play. The button for the other way to play is where it always is.
- They bounce by themselves until they hold for the first time, because there is nothing to lose down there.
- A fall begins the next run in less than a second, so there is no end. **Nimiq Space** and **Challenge** are in view at the beginning of a run instead, from ten meters on, and go when they fly high.
- The height to beat hangs in the sky, with a face beside it, as the marks of others do in Space.
- Scrolled away they rest, which ends the run, and they bounce again when somebody looks. After a press beside the post it goes on without sound.
- Nobody else is there. Others, and the best of today, would need a connection from every post.

On the front page Big Bounce runs in the same way, as [the first game](guests.md#big-bounce-as-the-first-game) of somebody new. Levels, presents, hats and the robot are only there, and not in a post.

## Nimiq Space X Arcade

The Arcade in a post is not a copy. It is the [Arcade for guests](guests.md#the-arcade) with its connection to the game server, so people from any post and from nimiq.space stand in the same room, see each other walk, wave and say emojis, and jump into the games from there. The connection goes from the browser straight to our server. X only shows the page.

It is the same client. Only what does not belong in a post is different, and asks `inPost()`:

- **The room has all of the window.** There are no bars beside it, whatever shape the window has (`layoutLetterbox` in `ui/hud.ts`).
- **The picture of the post** lies over it until the room is there (`cover.ts`). About 1.1 MB are loaded until somebody can press Play, and 1.8 MB until they see the room, without the music.
- **The card** has who they are, **Play**, and what they agree to. A guest is recorded, here as on the front page, so nobody is in the room before that press. Whoever has agreed once is in without the card, as far as their browser keeps anything for a page inside X.
- **Full screen:** a button beside the sound. X allows it (`allow="fullscreen"`), a browser only after a press, and where it cannot be done there is no button (`document.fullscreenEnabled`, so not in Safari on an iPhone). Nothing takes the whole screen by itself.
- **The wheel** scrolls the page of X. With Ctrl it zooms, and always on the full screen.
- **Two fingers** zoom the world and never the page (`touch-action` in `play.html`): a page that is zoomed in could not be zoomed out again over the world.
- **The back button** belongs to X: the game adds nothing to the history.
- **Nobody signs in from in there.** Somebody inside another page cannot see whom they give their login to. The button at the top, the gateway and everything that takes an account lead to nimiq.space in a tab of its own.
- **Whoever scrolls it away** or goes to another tab gives up their place after 45 seconds, as there are only so many ([`GUESTS_MAX`](guests.md#limits), for posts and the website together). When they look at it again they are back in, on their own.
- **When it is full or does not answer,** the card says so, with **Try again** and Big Bounce, which needs no place.

## What it does not do

This is about the games on their own. In the Arcade it is as in [guests.md](guests.md).

- **Nothing is kept or sent.** No account, no connection, no cookie, no storage, no counting. We do not know how often a game is played in a post.
- **Nothing counts.** A run is played in the browser alone, and nobody checks it. It is on no leaderboard, earns nothing and is not a run of a Daily Challenge: its layouts begin with `post:`, so none of them is ever one of a day. The points in a challenge are only what the link says.

## Adding a game

A new game of the hall with a world of its own needs an entry in `HALL_POST_GAMES` and in `games.ts`, and a picture: square, 1000 pixels, a moment of the game with its title at the top and nothing important in the middle, because X puts its play button there. `server/test/postPages.test.ts` says what is missing.

## Trying it

- **Here:** run the game server and the client as usual, set Guests, the hall and the game to Everyone, and open `/play/slide`. To see it in a frame, put `/play.html?slide` into an `<iframe>` with the sandbox above on a page of the same address.
- **Never load the front page in there.** It has bars beside the room, and it offers to sign in. When `play.html` cannot read its address it leads there, but inside a post it only shows a link.
- **As in the app of X:** open it with the tools of a browser as a phone that is 411 wide and 788 high, with `Twitter` in the user agent.
- **On X:** only with the real address, after a release. Post the link in a regular post from any account. X keeps what it read for a link, so after a change use `https://nimiq.space/play/slide?v=2`.
