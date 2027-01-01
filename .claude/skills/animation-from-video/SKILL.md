---
name: animation-from-video
description: Make or change a first-person weapon animation (inspect, draw, reload, attack) by measuring a Counter-Strike reference video frame by frame. Use before any animation work in this game, including retiming or fixing an existing animation.
---

# Animation from a reference video

The user judges animations against the real game. Animations made from memory were rejected, so measure a video first, then build.

## 1. Find a video

Known good ones:

- CS2, all reloads and inspects: https://www.youtube.com/watch?v=cQrhBvTY1AM (Dual Berettas inspect: 79.9 to 84.5 s; no P250 and no M4A4)
- CS:GO, all reloads: https://www.youtube.com/watch?v=WrEaIGGEK9A
- CS:GO, inspects: https://www.youtube.com/watch?v=Q9HelcCx5ws (P250: 26 to 32 s, M4A4: 107 to 112 s)
- CS:GO, karambit, also in slow motion: https://www.youtube.com/watch?v=IWSCxRWWIvk (right click: 138.2 to 139.4 s)
- CS2, every knife (draw, inspects, attacks; chapters in the description, some seconds off): https://www.youtube.com/watch?v=CgZXBBJnqkk and https://www.youtube.com/watch?v=d2PTSb3PBOQ
- CS2, knives before a clear sky (some parts mirrored, for the left hand): https://www.youtube.com/watch?v=dggdg8vnbGk
- CS2, grenades (draw, pin, throw): https://www.youtube.com/watch?v=vzNhk6k3JS8 (HE 807 s, incendiary 819 s, Molotov 832 s, flash 859 s, smoke 870 s)
- CS2 after the July 2025 animation update, every gun (draw, shot, inspect, reload), at real speed: https://www.youtube.com/watch?v=boSwnyDyezU (Desert Eagle draw: 111.0 to 111.73 s)
- CS2, grenade inspects: https://www.youtube.com/watch?v=zwgHbnEq2S8 and https://www.youtube.com/watch?v=gzXUb2AggOw

If none shows the move, search the web for another. If a video is in slow motion, work out its real speed before you note times. If you find no usable video, tell the user before you animate.

## 2. Split it into frames

View the video in the browser. Do not download it: the frames on screen are enough, and a download needs the user's permission.

1. Open the video in the built-in browser.
2. Run the code in `sheet.js` with the page's JavaScript tool. It adds `sheet(from, to, count, columns, crop)`, which draws frames with their times over the page.
3. Take a screenshot after each call:
   - `await sheet(60, 90, 28)` to find the move. Chapter marks can be several seconds off.
   - `await sheet(79.4, 82, 27)` for a frame every 0.1 s.
   - `await sheet(83, 84.4, 29)` for a frame every 0.05 s, where the move is fast.
   - `await sheet(83.6, 83.95, 8, 2)` for large frames of the key poses.

`crop` is `[x, y, width, height]` as fractions of the picture, 0 to 1. The default, `[0.1, 0.2, 0.8, 0.8]`, cuts off the top and a little of each side. `film.sh` shows the same area.

## 3. Write down what you see

Make a table before you write code. For each key pose note:

- the time from the start of the move
- where each hand is on the screen
- where the muzzle points and which side of the gun faces the viewer
- whether the hand is closed, loose or open
- for a spin: its direction, the number of turns, and the angle in each frame

Also note which hand leads and by how much, how long each pose is held, and any dip before a fast move.

## 4. Build it

- `public/js/guns/<id>.js`, `view.inspect`: the inspect of a normal gun. Keys place the closed right hand in view space and the gun follows it; `left` takes the support hand off the gun, `mag` puts it on the magazine. `twirl.js` plays it. Start from the inspect of a similar gun.
- `public/js/twirl.js`: inspects and draws where the hand opens or the weapon spins. Keys place the hand in view space, and the weapon follows it.
- `public/js/knifeswing.js`: the hold and attacks of the karambit and the talon (`MOVES`).
- `public/js/guns/knives/<id>.js`: every other knife, its model and all its moves (`view.moves`; the format is explained at the top of `public/js/knifemoves.js`). The hold and attacks most of them share are in `public/js/knifehold.js`. `m9.js` is a good example. A new knife also needs a line in `public/js/guns/knives.js` and in `KNIVES` in `public/shared/knives.js`.
- `public/js/guns/<grenade>.js`, `view.moves`: a grenade's hold, draw, pin, throw, lob and inspects, in the same format as the knives, plus tracks for the left hand. What the grenades share is in `public/js/nadehold.js`. `hegrenade.js` is a good example.
- `public/js/viewmodel.js`: the other reload, draw and inspect poses (`LIFT`, `TWO`, `TRACKS`). Settings for one gun are in `public/js/guns/<id>.js`.
- `public/js/arms.js`: finger poses (`HOLDS`) and the forearms.
- `public/shared/reload.js`: reload timing. The server uses it too.

To turn a screen position into view space at depth `d` (about 0.4 m), with `fx` and `fy` from 0 to 1 across the whole picture:

    x = (fx - 0.5) * 2.14 * d
    y = (0.5 - fy) * 1.20 * d
    z = -d

Sheets are cropped, so convert first. For a point at `u`, `v` (0 to 1) inside one frame of a sheet with the default crop: `fx = 0.1 + 0.8 * u`, `fy = 0.2 + 0.8 * v`.

What the user asked for:

- Make reloads rather slow. Use the same animation whether or not the magazine was empty. Pull the charging handle all the way back.
- The draw uses the same handle pull as the end of the reload.
- The gun returns to the aim in one sweep, without a second lift.
- An arm never covers the middle of the screen.
- Pistols have quiet draw cues (pistolup, pistolback, pistolfwd, pistolcatch): keep them in step with the animation. Ask before you add any new sound.

## 5. Compare with the video

If you change an existing animation, render it once before you edit, so that you can compare.

Start the server on port 5859 (`node server.js --port 5859`; the user's own server uses 5858). Then, from the project root:

    bash .claude/skills/animation-from-video/film.sh <temp folder>/out.png "gun=elite&act=inspect&n=28&cols=5"

Save the images outside the repository.

`film.sh` lists its options at the top. Each frame shows the time in seconds, then `L` and `R`, the largest bend of each wrist in degrees since the frame before, then `a`, the largest acceleration of the left hand (a sudden high value can mean a jump). The bottom line shows the length of the move and the times of its sounds.

Film times start at 0, so subtract the start of the move from your video times. To film only a part, set `k0` and `k1` to its start and end divided by the length of the move. To film exact times, give `t=0,0.4,1.2` instead of `n`. Compare film and sheet side by side, and render the fast parts again with more frames.

`film.sh` shows a knife's attacks too (`act=slash`, `slash2`, `stab`) and its hold (`act=rest`, with `n=2`). `v=1` picks the second of several draws or inspects. For a grenade there are also `act=pin`, `throw`, `lob` and `tap` (a quick click).

Check that:

- poses and times match the video
- wrists stay at 35 degrees or less, or no worse than before your change
- nothing passes through a hand or the other gun
- a shot, a reload or a weapon switch in the middle of the move brings gun and hands back without a jump (`film.sh` cannot show this: try it in the game, or tell the user it is not tested)

Run at most two renders at once, because the machine overheats. When you finish, stop your server and check that no `public/__film*` file is left.
