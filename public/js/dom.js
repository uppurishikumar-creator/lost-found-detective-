/** Tiny DOM helpers shared by every module. */

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const pct = (n) => `${Math.round(n * 100)}%`;

/**
 * XSS-safe element builder. Attributes and children are set via setAttribute / textContent,
 * never innerHTML, so server data can be rendered without escaping concerns.
 */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else node.setAttribute(key, value);
  }
  children.flat().forEach((child) => {
    if (child != null) node.append(child.nodeType ? child : document.createTextNode(child));
  });
  return node;
}

/** Sets --i on each node so CSS can stagger entry animations. */
export function stagger(nodes) {
  nodes.forEach((node, i) => node.style.setProperty('--i', i));
}
