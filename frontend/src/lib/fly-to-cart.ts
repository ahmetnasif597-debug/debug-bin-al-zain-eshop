const FLY_DURATION_MS = 1100;

function getVisibleCartTarget(): HTMLElement | null {
  const targets = Array.from(document.querySelectorAll<HTMLElement>("[data-cart-icon]"));
  for (const target of targets) {
    const rect = target.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return target;
  }
  return null;
}

function bounceCart(target: HTMLElement) {
  target.classList.remove("cart-bounce");
  // Restart the animation when it is already running.
  void target.offsetWidth;
  target.classList.add("cart-bounce");
  const cleanUp = () => {
    target.classList.remove("cart-bounce");
    target.removeEventListener("animationend", cleanUp);
  };
  target.addEventListener("animationend", cleanUp);
  window.setTimeout(cleanUp, 700);
}

/**
 * Clones the product image and flies it to the visible cart icon,
 * then bounces the cart icon to confirm the item was added.
 */
export function flyToCart(source: Element | null | undefined, imageUrl?: string | null) {
  if (!source) return;
  const src = imageUrl || (source instanceof HTMLImageElement ? source.currentSrc || source.src : "");
  if (!src) return;

  const target = getVisibleCartTarget();
  if (!target) return;

  const sourceRect = source.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  if (sourceRect.width === 0 || sourceRect.height === 0) return;

  const size = Math.min(sourceRect.width, sourceRect.height, 110);
  const startLeft = sourceRect.left + sourceRect.width / 2 - size / 2;
  const startTop = sourceRect.top + sourceRect.height / 2 - size / 2;

  const clone = document.createElement("img");
  clone.src = src;
  clone.alt = "";
  clone.setAttribute("aria-hidden", "true");
  clone.className = "fly-to-cart-clone";
  clone.style.left = `${startLeft}px`;
  clone.style.top = `${startTop}px`;
  clone.style.width = `${size}px`;
  clone.style.height = `${size}px`;

  const endX = targetRect.left + targetRect.width / 2 - (startLeft + size / 2);
  const endY = targetRect.top + targetRect.height / 2 - (startTop + size / 2);
  const endScale = Math.max(24 / size, 0.15);

  clone.style.setProperty("--fly-x", `${endX}px`);
  clone.style.setProperty("--fly-y", `${endY}px`);
  clone.style.setProperty("--fly-scale", `${endScale}`);

  document.body.appendChild(clone);

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    clone.remove();
    bounceCart(target);
  };
  clone.addEventListener("animationend", finish, { once: true });
  window.setTimeout(finish, FLY_DURATION_MS + 250);
}
