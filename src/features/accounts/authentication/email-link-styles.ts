// The email callbacks serve plain HTML under a hash-only style policy, without app CSS or font requests.
export const emailLinkStyles = `
* { box-sizing: border-box; }
html { color-scheme: dark; background: #0b0d12; }
body {
  margin: 0; min-height: 100dvh; color: #e8eaf0;
  background: radial-gradient(60rem 30rem at 50% -10%, rgb(167 139 250 / 8%), transparent 70%);
  font: 400 1rem/1.5 system-ui, sans-serif; overflow-wrap: anywhere;
}
header {
  display: flex; align-items: center; gap: .75rem; height: 4rem; padding-inline: 2rem;
  border-bottom: 1px solid #262b36; font-weight: 600; letter-spacing: -.01em;
}
header span {
  display: grid; place-items: center; width: 2rem; height: 2rem;
  border: 1px solid rgb(167 139 250 / 35%); border-radius: .5rem;
  background: rgb(167 139 250 / 12%); color: #a78bfa; font: 600 .75rem/1 ui-monospace, monospace;
}
main { display: grid; justify-items: center; padding: 2.5rem 1rem; }
.panel {
  width: min(28rem, 100%); padding: 2rem; border: 1px solid #343a47;
  border-radius: .75rem; background: #12151c;
}
h1 { margin: 0; font-size: 1.75rem; font-weight: 600; line-height: 2.25rem; letter-spacing: -.02em; }
p { margin: .25rem 0 1.5rem; color: #a1a9b8; }
button {
  width: 100%; min-height: 2.75rem; padding: .5rem 1rem; border: 1px solid transparent;
  border-radius: .5rem; background: #a78bfa; color: #0b0d12;
  font: 500 .9375rem/1.25rem system-ui, sans-serif; cursor: pointer;
}
button:focus-visible { outline: 2px solid #a78bfa; outline-offset: 2px; }
@media (hover: hover) { button:hover { background: #b9a3fb; } }
@media (max-width: 39.99rem) {
  header { height: 3.5rem; padding-inline: 1.5rem; }
  main { padding: .75rem .75rem 1.5rem; }
  .panel { padding: 1.25rem 1rem; }
  p { margin-bottom: 1rem; }
}
`;
