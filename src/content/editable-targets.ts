export function targetToElement(target: EventTarget | null): Element | null {
  if (!target) {
    return null;
  }

  if (target instanceof Element) {
    return target;
  }

  if (target instanceof Node) {
    return target.parentElement;
  }

  return null;
}

export function isBlockedTypingTarget(target: EventTarget | null): boolean {
  const element = targetToElement(target);

  if (!element) {
    return false;
  }

  const input = element.closest("input");

  if (!input) {
    return false;
  }

  return input.type.toLowerCase() === "password";
}
