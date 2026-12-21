# Draw how something works

For “draw me how sign-in works”, “explain this with a picture” or “add that to Sketches”. Each project keeps one lasting board of drawings in `.mocks/sketches`. Old drawings stay, so it grows into a guide to the project.

Use [explore](explore.md) instead for how something should look.

## Steps

1. Find out how it really works. Read the code or docs the drawing is about. Leave out anything you could not confirm, and say so in chat.
2. Run this from the project. It makes the board if there is none, puts it on the server and prints the folder, the link and the number of the next drawing. A worktree uses its main checkout’s board.

   ```sh
   node "$M" sketch .
   ```

3. Write `<number>-<topic>.html` in that folder with the kit, below.
4. Put it on the board. `--name` is the title and `--axis` is the one-sentence answer.

   ```sh
   node "$M" add "$D" 03 --name "How sign-in works" --axis "The browser asks once, then keeps a key." --src 03-sign-in.html
   ```

5. Give the link and one or two plain sentences. Skip `finish`, brands, design skills and the eight-option limit. They are for mocks.

To correct or redo a drawing, copy its file under a new name and use `round "$D" 03 --from 03/1 --src 03-sign-in-r2.html --note "What changed"`.

## The kit

`kit.js` is already in the folder. It places the boxes, routes the threads and draws them out once.

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>How sign-in works</title>
<body>
<script src="kit.js"></script>
<script>
draw({
  title: 'How sign-in works',
  say: 'The browser asks once, then keeps a key.',
  boxes: {
    you: { at: [1, 1], name: 'You', say: 'Type your email' },
    site: { at: [2, 1], name: 'The site', say: 'Checks who you are', color: 'blue' },
    key: { at: [3, 1], name: 'A key', say: 'Kept for 30 days', color: 'mint' },
  },
  wires: [['you', 'site', 'asks'], ['site', 'key', 'makes']],
  areas: [{ name: 'In your browser', holds: ['key'], color: 'mint' }],
})
</script>
```

- `at` is `[column, row]`, counted from 1. Read left to right, then down. Four columns and three rows fit well.
- A wire is `[from, to, word, color]`. The word is one to three words, and may be left out. A wire takes the color of the box it leaves.
- Colors are `gray`, `orange`, `cyan`, `violet`, `mint`, `pink`, `blue`, `green` and `red`. One color means one thing. Red is for what goes wrong.
- An area must hold only its own boxes, and they must be next to each other.

Use plain HTML and SVG for what boxes cannot show, such as a timeline, a chart or layers. Keep the kit’s black page, type and colors.

## Make it clear

- One idea in each drawing. Three to seven boxes. Split anything bigger into two drawings.
- Title it as the question, “How …” or “What happens when …”. Put the answer in `say`.
- Use the words the person uses. Name a file or function only if they asked about code.
- Say what each box does in two to five words.
