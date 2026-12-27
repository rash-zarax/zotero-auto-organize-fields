const controller = window.arguments[0].wrappedJSObject;
const get = id => document.getElementById(id);
const BUTTONS = ["skip", "apply", "apply-all"];
// Return the user's answer to each question
let readers = [];

function create(name, properties = {}, ...children) {
  let element = Object.assign(document.createElement(name), properties);
  element.append(...children);
  return element;
}

/**
 * The text with the words the plugin isn't sure about highlighted
 */
function highlight(text, words) {
  if (!words.length) return [text];
  let escaped = words.map(word => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  let parts = text.split(new RegExp(`(?<![\\p{L}\\p{N}])(${escaped.join("|")})(?![\\p{L}\\p{N}])`, "u"));
  return parts.map((part, i) => i % 2 ? create("mark", { textContent: part }) : part);
}

function createText({ before, after, unsure }) {
  let input = create("textarea", { value: after, rows: 1, spellcheck: false, ariaLabel: "New value" });
  let checkbox = create("input", { type: "checkbox", checked: true });
  checkbox.addEventListener("change", () => input.disabled = !checkbox.checked);
  input.addEventListener("keydown", event => {
    if (event.key == "Enter") {
      event.preventDefault();
      answer();
    }
  });
  let read = () => checkbox.checked ? { text: input.value } : { skip: true };
  return [read, [
    create("div", { className: "row" }, create("span", { textContent: "Now" }), create("span", { className: "before" }, ...highlight(before, unsure))),
    create("div", { className: "row" }, create("span", { textContent: "New" }), input,
      create("label", { className: "use" }, checkbox, "Change this field"))
  ]];
}

function createConflict({ before, after }, index) {
  let options = [["field", "Keep the field, remove from Extra: ", before], ["extra", "Use the one from Extra: ", after], ["", "Leave both", ""]];
  let inputs = options.map(([value]) => create("input", { type: "radio", name: "conflict" + index, value, checked: value == "" }));
  let read = () => {
    let choice = inputs.find(input => input.checked).value;
    return choice ? { choice } : { skip: true };
  };
  return [read, [create("div", { className: "row" }, create("span", { textContent: "Use" }), create("div", {},
    ...options.map(([_value, label, text], i) => create("label", {}, inputs[i], create("span", {}, label, create("strong", { textContent: text })))))
  )]];
}

function update() {
  let review = controller.getCurrent();
  if (!review) {
    window.close();
    return;
  }
  let count = controller.getCount();
  get("count").textContent = count == 1 ? "Last one" : `${count} left`;
  get("title").textContent = review.title;
  get("details-text").textContent = review.details;
  readers = [];
  get("questions").replaceChildren(...review.questions.map((question, i) => {
    let [read, rows] = question.type == "conflict" ? createConflict(question, i) : createText(question);
    readers.push(read);
    return create("fieldset", {},
      create("legend", { textContent: question.label }),
      create("span", { className: "reason", textContent: question.reason }),
      ...rows);
  }));
  get("questions").scrollTop = 0;
  get("questions").querySelector("textarea, input")?.focus();
}

async function run(action) {
  if (get("apply").disabled) return;
  for (let id of BUTTONS) get(id).disabled = true;
  get("error").textContent = "";
  try {
    await action();
    update();
  }
  catch (e) {
    get("error").textContent = `This could not be saved: ${e.message || e}`;
  }
  for (let id of BUTTONS) get(id).disabled = false;
}

const answer = () => run(() => controller.decide(readers.map(read => read())));

window.addEventListener("DOMContentLoaded", () => {
  get("apply").addEventListener("click", answer);
  get("skip").addEventListener("click", () => run(() => controller.decide(readers.map(() => ({ skip: true })))));
  get("show").addEventListener("click", () => controller.showItem());
  get("apply-all").addEventListener("click", () => {
    let count = controller.getCount();
    let text = `Accept the proposals for ${count == 1 ? "this reference" : `all ${count} references`} without looking at them?\n\n`
      + "Where Extra says something else than the field, both stay. You can undo this from the toolbar menu.";
    if (Services.prompt.confirm(window, "Auto-organize Fields", text)) run(() => controller.applyAll());
  });
  update();
});
window.addEventListener("keydown", event => {
  if (event.key == "Escape") window.close();
});
window.addEventListener("unload", () => controller.onClose());
