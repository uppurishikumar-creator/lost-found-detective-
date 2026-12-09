/** "Report lost" / "Report found" forms: photo handling, demo fill, submission with live pipeline animation. */
import { $, $$, reduceMotion, sleep } from '../dom.js';
import { api } from '../api.js';
import { DEMOS, locationOf } from '../config.js';
import { pipeline } from '../pipeline.js';
import { toast } from '../notify.js';
import { showResult } from './cases.js';

const MAX_IMAGE_SIDE = 1024;
const MIN_ANIMATION_MS = 1500; // keep the pipeline animation visible even when the API is instant

/** datetime-local value for "now" in the user's timezone. */
const nowLocal = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

/** Downscales a photo in the browser so uploads stay small. Returns a JPEG data URL. */
async function shrinkImage(file) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  const img = await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = dataUrl;
  });
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

function buildPayload(form, image) {
  const fields = Object.fromEntries(new FormData(form).entries());
  delete fields.photo;
  return {
    ...fields,
    location: locationOf(fields.location || ''),
    when: fields.when ? new Date(fields.when).toISOString() : '',
    image: image || null
  };
}

function initForm(form) {
  const kind = form.dataset.kind;
  const errorBox = $('.err', form);
  const preview = $('.preview', form);
  const button = $('.primary', form);
  const buttonLabel = $('span', button);
  const idleText = buttonLabel.textContent;
  let image = null;

  $('input[name=photo]', form).addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) {
      preview.hidden = true;
      image = null;
      return;
    }
    try {
      image = await shrinkImage(file);
      preview.src = image;
      preview.alt = 'Preview of the uploaded photo';
      preview.hidden = false;
    } catch {
      errorBox.textContent = 'Could not read that image.';
    }
  });

  $('[data-demo]', form).addEventListener('click', () => {
    for (const [name, value] of Object.entries(DEMOS[kind])) {
      const field = form.elements[name];
      if (field) field.value = value;
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.textContent = '';
    button.disabled = true;
    buttonLabel.textContent = 'Agents are working...';
    scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    const animation = pipeline.run(2);
    try {
      const [result] = await Promise.all([
        api(`/api/${kind}`, { method: 'POST', body: buildPayload(form, image) }),
        sleep(reduceMotion ? 0 : MIN_ANIMATION_MS)
      ]);
      await animation.stop();
      const matched = result.cases.length > 0;
      if (matched)
        await pipeline.finish(
          4,
          `Match found! ${result.cases.length} case(s) opened. Answer the ownership questions to unlock pickup.`
        );
      else
        await pipeline.finish(
          2,
          'No match yet. The Matcher will keep watching and notify you automatically.'
        );
      toast(
        'ok',
        matched ? 'Match found!' : 'Report saved',
        matched
          ? `${result.cases.length} possible match(es) - verify ownership to unlock pickup.`
          : 'We will notify you when something matches.',
        matched ? '\u{1F575}' : '\u{1F4DD}'
      );
      showResult(result, kind);
      form.reset();
      image = null;
      preview.hidden = true;
      resetWhenFields(form);
      location.hash = '#/cases';
    } catch (error) {
      await animation.stop();
      pipeline.reset();
      pipeline.note('Something went wrong - agents are standing by.');
      errorBox.textContent = error.message;
      const card = form.closest('.card');
      card.classList.add('shake');
      setTimeout(() => card.classList.remove('shake'), 450);
    } finally {
      button.disabled = false;
      buttonLabel.textContent = idleText;
    }
  });
}

function resetWhenFields(root = document) {
  $$('input[name=when]', root).forEach((input) => {
    input.value = nowLocal();
    input.max = nowLocal();
  });
}

export function initForms() {
  resetWhenFields();
  $$('form.report').forEach(initForm);
}
