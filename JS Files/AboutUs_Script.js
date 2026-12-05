(function () {
  "use strict";

  var $ = function (selector, context) {
      return (context || document).querySelector(selector);
    },
    $$ = function (selector, context) {
      return Array.prototype.slice.call(
        (context || document).querySelectorAll(selector),
      );
    },
    root = document.documentElement,
    currencies = {
      PHP: { rate: 1, symbol: "₱" },
      USD: { rate: 0.0172, symbol: "$" },
      EUR: { rate: 0.0159, symbol: "€" },
    };

  function readStorage(key, fallback) {
    try {
      var value = localStorage.getItem(key);
      return value === null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (error) {
      showToast("Your browser could not save this preference.");
    }
  }

  function ensureToastContainer() {
    var container = $("#toastContainer");
    if (!container) {
      container = document.createElement("div");
      container.id = "toastContainer";
      container.className = "toast-container";
      container.setAttribute("aria-live", "polite");
      document.body.appendChild(container);
    }
    return container;
  }

  function showToast(message) {
    var container = ensureToastContainer();
    var toast = document.createElement("div");
    toast.className = "toast";
    toast.setAttribute("role", "status");
    toast.textContent = message;
    container.appendChild(toast);
    window.setTimeout(function () {
      toast.remove();
    }, 2400);
  }

  var currency = readStorage("cssp-cur", "PHP");
  if (!currencies[currency]) currency = "PHP";

  function formatPrice(amount) {
    var converted = amount * currencies[currency].rate;
    return (
      currencies[currency].symbol +
      converted.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
  }

  /* =========================================
     THEME TOGGLE (LIGHT / DARK)
     ========================================= */
  function setTheme(theme) {
    var nextTheme = theme === "dark" ? "dark" : "light";
    root.setAttribute("data-theme", nextTheme);
    var tg = $("#tg");
    if (tg) {
      tg.innerHTML =
        '<i class="fa-solid fa-' + (nextTheme === "dark" ? "sun" : "moon") + '"></i>';
      tg.setAttribute(
        "aria-label",
        nextTheme === "dark" ? "Switch to light theme" : "Switch to dark theme",
      );
    }
    writeStorage("cssp-theme", nextTheme);
  }

  var savedTheme = readStorage("cssp-theme", "");
  if (savedTheme !== "light" && savedTheme !== "dark") {
    savedTheme =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
  }
  setTheme(savedTheme);

  document.addEventListener("click", function (event) {
    var toggleBtn = event.target.closest("#tg");
    if (!toggleBtn) return;
    event.preventDefault();
    var currentTheme = root.getAttribute("data-theme") === "dark" ? "dark" : "light";
    setTheme(currentTheme === "dark" ? "light" : "dark");
  });

  var nav = $("#nav"),
    menu = $("#menu"),
    burger = $("#burger");

  function closeDropdowns() {
    $$(".dd.open").forEach(function (dropdown) {
      dropdown.classList.remove("open");
      var button = $("button", dropdown);
      if (button) button.setAttribute("aria-expanded", "false");
    });
  }

  function setMenu(open) {
    if (!menu || !burger) return;
    menu.classList.toggle("open", open);
    burger.setAttribute("aria-expanded", String(open));
  }

  $$(".dd").forEach(function (dropdown) {
    var button = dropdown.querySelector(":scope > button");
    if (!button) return;
    button.addEventListener("click", function (event) {
      event.stopPropagation();
      var opening = !dropdown.classList.contains("open");
      closeDropdowns();
      dropdown.classList.toggle("open", opening);
      button.setAttribute("aria-expanded", String(opening));
    });
  });

  if (burger) {
    burger.addEventListener("click", function (event) {
      event.stopPropagation();
      setMenu(!menu || !menu.classList.contains("open"));
    });
  }

  $$(".menu a").forEach(function (link) {
    link.addEventListener("click", function () {
      closeDropdowns();
      setMenu(false);
    });
  });

  document.addEventListener("click", function (event) {
    if (!event.target.closest(".dd")) closeDropdowns();
    if (!event.target.closest("#menu, #burger")) setMenu(false);
  });

  function onScroll() {
    var scrollTop =
      window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
    var scrollable =
      Math.max(
        document.documentElement.scrollHeight,
        document.body ? document.body.scrollHeight : 0,
      ) - window.innerHeight;
    if (nav) nav.classList.toggle("scrolled", scrollTop > 10);
    if ($("#toTop")) $("#toTop").classList.toggle("show", scrollTop > 500);
    if ($("#prog")) {
      $("#prog").style.width =
        (scrollable > 0 ? Math.min(100, Math.max(0, (scrollTop / scrollable) * 100)) : 0) +
        "%";
    }
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  if ($("#toTop")) {
    $("#toTop").addEventListener("click", function () {
      try {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (err) {
        window.scrollTo(0, 0);
      }
    });
  }

  var cart = [],
    uniformSizeReference = [
      { size: "S", label: "Small", chest: "86–90", waist: "72–76", height: "160–165" },
      { size: "M", label: "Medium", chest: "91–96", waist: "77–82", height: "166–170" },
      { size: "L", label: "Large", chest: "97–102", waist: "83–88", height: "171–176" },
      { size: "XL", label: "X-Large", chest: "103–110", waist: "89–96", height: "177–182" },
      { size: "2XL", label: "XX-Large", chest: "111–118", waist: "97–104", height: "183–188" },
    ],
    shoeSizeReference = [
      { size: "7", eu: "41", length: "26.0 cm" },
      { size: "8", eu: "42", length: "26.7 cm" },
      { size: "9", eu: "43", length: "27.3 cm" },
      { size: "10", eu: "44", length: "28.0 cm" },
      { size: "11", eu: "45", length: "28.7 cm" },
    ],
    activeProduct = null,
    selectedSize = null,
    galleryImages = [],
    galleryIndex = 0,
    sessionUser = null,
    csrfToken = "",
    pendingCheckout = false,
    accountMode = "login";

  function migrateLegacyCart(legacyCart) {
    if (!Array.isArray(legacyCart)) return [];
    return legacyCart.reduce(function (migrated, item) {
      if (!item || typeof item.name !== "string" || typeof item.size !== "string") {
        return migrated;
      }
      var card = $$(".product-card").find(function (productCard) {
          return productCard.dataset.name === item.name;
        }),
        quantity = Number(item.quantity),
        size = item.size.trim().toUpperCase();
      if (!card || !Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
        return migrated;
      }

      var sizeReference, sizeLabel;
      if (card.dataset.type === "Shoes") {
        size = size.replace(/^PH\s*/, "");
        var euSize = size.match(/^EU\s*(\d+)$/);
        if (euSize) size = String(Number(euSize[1]) - 34);
        sizeReference = shoeSizeReference.find(function (reference) {
          return reference.size === size;
        });
        if (!sizeReference) return migrated;
        sizeLabel =
          "PH " +
          sizeReference.size +
          " (EU " +
          sizeReference.eu +
          " · " +
          sizeReference.length +
          ")";
      } else {
        var uniformSizeLabels = {
          SMALL: "S",
          MEDIUM: "M",
          LARGE: "L",
          "X-LARGE": "XL",
          "XX-LARGE": "2XL",
        };
        size = uniformSizeLabels[size] || size;
        sizeReference = uniformSizeReference.find(function (reference) {
          return reference.size === size;
        });
        if (!sizeReference) return migrated;
        sizeLabel = sizeReference.label;
      }

      migrated.push({
        sku: card.dataset.sku,
        name: card.dataset.name,
        price: Number(card.dataset.price),
        quantity: quantity,
        size: sizeReference.size,
        sizeLabel: sizeLabel,
      });
      return migrated;
    }, []);
  }

  if (window.CSSPSiteState) {
    try {
      var currentCart = window.CSSPSiteState.getCart();
      if (currentCart === null) {
        var legacyCart = JSON.parse(readStorage("cssp-products-cart", "[]"));
        cart = migrateLegacyCart(legacyCart);
        if (!window.CSSPSiteState.setCart(cart)) {
          showToast("Your cart could not be saved in this browser.");
        }
        if (Array.isArray(legacyCart) && cart.length < legacyCart.length) {
          showToast("Some saved cart selections need to be added again with a supported size.");
        }
      } else {
        var validSavedCart = currentCart.filter(function (item) {
          var hasValidFields =
            item &&
            typeof item.sku === "string" &&
            typeof item.name === "string" &&
            Number.isFinite(Number(item.price)) &&
            Number(item.price) >= 0 &&
            Number.isInteger(Number(item.quantity)) &&
            Number(item.quantity) > 0 &&
            typeof item.size === "string" &&
            typeof item.sizeLabel === "string";
          if (!hasValidFields) return false;
          if (!item.sku) return !item.size;
          return item.sku.indexOf("SHO-") === 0
            ? shoeSizeReference.some(function (reference) {
                return reference.size === item.size;
              })
            : uniformSizeReference.some(function (reference) {
                return reference.size === item.size;
              });
        });
        cart = validSavedCart.map(function (item) {
          return {
            sku: item.sku,
            name: item.name,
            price: Number(item.price),
            quantity: Number(item.quantity),
            size: item.size,
            sizeLabel: item.sku
              ? item.sku.indexOf("SHO-") === 0
                ? item.sizeLabel
                : uniformSizeReference.find(function (reference) {
                    return reference.size === item.size;
                  }).label
              : "",
          };
        });
        if (!window.CSSPSiteState.setCart(cart)) {
          showToast("Your cart could not be saved in this browser.");
        }
        if (cart.length < currentCart.length) {
          showToast("Some saved cart selections need to be added again with a supported size.");
        }
      }
    } catch (error) {
      cart = [];
    }
  }

  function saveCart() {
    if (!window.CSSPSiteState) return;
    if (!window.CSSPSiteState.setCart(cart)) {
      showToast("Your cart could not be saved in this browser.");
    }
  }

  function makeButton(label, action, icon, className) {
    var button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", label);
    button.dataset.cartAction = action;
    if (className) button.className = className;
    var glyph = document.createElement("i");
    glyph.className = "fa-solid fa-" + icon;
    button.appendChild(glyph);
    return button;
  }

  function renderCart() {
    var list = $("#cartList"),
      itemCount = 0,
      total = 0;

    if (list) {
      list.replaceChildren();
      if (!cart.length) {
        var empty = document.createElement("div");
        empty.className = "cart-empty";
        empty.innerHTML =
          '<i class="fa-solid fa-basket-shopping" aria-hidden="true"></i><b>Your cart is waiting.</b><span>Add an item to see it here.</span>';
        list.appendChild(empty);
      } else {
        cart.forEach(function (item, index) {
          itemCount += item.quantity;
          total += item.price * item.quantity;

          var row = document.createElement("div"),
            name = document.createElement("b"),
            detail = document.createElement("span"),
            price = document.createElement("span"),
            controls = document.createElement("div");
          row.className = "ci";
          name.textContent = item.name;
          detail.className = "cart-item-detail";
          detail.textContent =
            (item.sku
              ? "Size: " + item.sizeLabel
              : "Quote item · Not available for online checkout") +
            " · Unit price " +
            formatPrice(item.price);
          price.className = "cart-item-price";
          price.textContent = formatPrice(item.price * item.quantity);
          controls.className = "cart-item-controls";
          controls.appendChild(
            makeButton("Decrease quantity", "decrease", "minus"),
          );
          var quantity = document.createElement("span");
          quantity.textContent = String(item.quantity);
          quantity.setAttribute("aria-label", "Quantity");
          controls.appendChild(quantity);
          controls.appendChild(
            makeButton("Increase quantity", "increase", "plus"),
          );
          var removeButton = makeButton(
            "Remove " + item.name,
            "remove",
            "trash",
            "cart-remove",
          );
          controls.appendChild(removeButton);
          row.dataset.index = String(index);
          row.appendChild(name);
          row.appendChild(detail);
          row.appendChild(price);
          row.appendChild(controls);
          list.appendChild(row);
        });
      }
    }

    if ($("#cartCount")) {
      $("#cartCount").textContent = String(itemCount);
      $("#cartCount").setAttribute(
        "aria-label",
        itemCount + (itemCount === 1 ? " item in cart" : " items in cart"),
      );
    }
    if ($("#cartTot")) $("#cartTot").textContent = formatPrice(total);
    if ($("#curCode")) $("#curCode").textContent = currency;

    $$("[data-cur]").forEach(function (button) {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.cur === currency),
      );
    });
    $$(".card-price[data-base]").forEach(function (priceEl) {
      priceEl.textContent = formatPrice(Number(priceEl.dataset.base));
    });
    if (activeProduct && $("#productDetailPrice")) {
      $("#productDetailPrice").textContent = formatPrice(activeProduct.price);
    }
    if ($("#checkout") && $("#checkout").classList.contains("open") && $("#checkoutSubtotal")) {
      $("#checkoutSubtotal").textContent = formatPrice(
        cart.reduce(function (sum, item) {
          return sum + item.price * item.quantity;
        }, 0),
      );
    }
  }

  function isOrderableCartItem(item) {
    if (!item.sku || !item.size) return false;
    var references =
      item.sku.indexOf("SHO-") === 0
        ? shoeSizeReference
        : uniformSizeReference;
    return references.some(function (reference) {
      return reference.size === item.size;
    });
  }

  if (window.CSSPSiteState && typeof window.CSSPSiteState.onCartChange === "function") {
    window.CSSPSiteState.onCartChange(function (updatedCart) {
      cart = updatedCart;
      renderCart();
    });
  }

  var cartBackdrop = document.createElement("div");
  cartBackdrop.className = "cart-backdrop";
  cartBackdrop.setAttribute("aria-hidden", "true");
  document.body.appendChild(cartBackdrop);

  function closeOverlays() {
    if ($("#account") && $("#account").classList.contains("open") && !sessionUser) {
      pendingCheckout = false;
    }
    $$(".ov.open").forEach(function (overlay) {
      overlay.classList.remove("open");
      overlay.setAttribute("aria-hidden", "true");
    });
    if ($("#drawer")) {
      $("#drawer").classList.remove("open");
      $("#drawer").setAttribute("aria-hidden", "true");
    }
    if ($("#cartBtn")) $("#cartBtn").setAttribute("aria-expanded", "false");
    cartBackdrop.classList.remove("open");
    closeDropdowns();
  }

  function openOverlay(overlay) {
    if (!overlay) return;
    closeOverlays();
    overlay.classList.add("open");
    overlay.setAttribute("aria-hidden", "false");
    var focusTarget =
      overlay.id === "productOptions"
        ? $("[data-close]", overlay)
        : $("input", overlay);
    if (focusTarget) {
      window.setTimeout(function () {
        focusTarget.focus();
      }, 100);
    }
  }

  function openCart() {
    if (!$("#drawer")) return;
    closeOverlays();
    $("#drawer").classList.add("open");
    $("#drawer").setAttribute("aria-hidden", "false");
    if ($("#cartBtn")) $("#cartBtn").setAttribute("aria-expanded", "true");
    cartBackdrop.classList.add("open");
    var closeButton = $("#drawer [data-close]");
    if (closeButton) closeButton.focus();
  }

  if ($("#drawer")) $("#drawer").setAttribute("aria-hidden", "true");
  if ($("#cartBtn")) {
    $("#cartBtn").setAttribute("aria-expanded", "false");
    $("#cartBtn").addEventListener("click", openCart);
  }
  if ($("#searchBtn")) {
    $("#searchBtn").addEventListener("click", function () {
      openOverlay($("#search"));
    });
  }
  cartBackdrop.addEventListener("click", closeOverlays);

  if ($("#drawer")) {
    $("#drawer").addEventListener("click", function (event) {
      var actionButton = event.target.closest("[data-cart-action]");
      if (!actionButton) return;
      var row = actionButton.closest(".ci"),
        index = Number(row.dataset.index),
        action = actionButton.dataset.cartAction;
      if (!cart[index]) return;
      if (action === "increase") cart[index].quantity += 1;
      if (action === "increase" && cart[index].quantity > 999) {
        cart[index].quantity = 999;
        showToast("A maximum of 999 units can be ordered per size.");
      }
      if (action === "decrease") {
        cart[index].quantity -= 1;
        if (cart[index].quantity <= 0) cart.splice(index, 1);
      }
      if (action === "remove") cart.splice(index, 1);
      saveCart();
      renderCart();
    });
  }

  if ($("[data-cart-clear]")) {
    $("[data-cart-clear]").addEventListener("click", function () {
      cart = [];
      saveCart();
      renderCart();
      showToast("Cart cleared.");
    });
  }

  function openCheckout() {
    if (!cart.length) {
      showToast("Add a product to your cart before checking out.");
      return;
    }
    if (cart.some(function (item) { return !isOrderableCartItem(item); })) {
      showToast("Remove quote-only items from your cart before online checkout.");
      return;
    }
    if ($("#checkoutForm")) $("#checkoutForm").reset();
    if ($("#checkoutPhone")) $("#checkoutPhone").value = (sessionUser && sessionUser.phone) || "";
    if ($("#checkoutSubtotal")) {
      $("#checkoutSubtotal").textContent = formatPrice(
        cart.reduce(function (sum, item) {
          return sum + item.price * item.quantity;
        }, 0),
      );
    }
    if ($("#checkoutError")) $("#checkoutError").textContent = "";
    openOverlay($("#checkout"));
  }

  function beginCheckout() {
    if (!cart.length) {
      showToast("Add a product to your cart before checking out.");
      return;
    }
    if (cart.some(function (item) { return !isOrderableCartItem(item); })) {
      showToast("Remove quote-only items from your cart before online checkout.");
      return;
    }
    if (!sessionUser) {
      pendingCheckout = true;
      setAccountMode("login");
      if ($("#accountMessage")) {
        $("#accountMessage").textContent =
          "Log in or create an account to place your order.";
      }
      openOverlay($("#account"));
      return;
    }
    openCheckout();
  }

  $$("[data-checkout]").forEach(function (button) {
    button.addEventListener("click", beginCheckout);
  });

  $$("[data-cur]").forEach(function (button) {
    button.addEventListener("click", function () {
      if (!currencies[button.dataset.cur]) return;
      currency = button.dataset.cur;
      writeStorage("cssp-cur", currency);
      closeDropdowns();
      renderCart();
    });
  });

  function setAccountMode(mode) {
    accountMode = mode;
    if ($("#account")) {
      $$("[data-tab]", $("#account")).forEach(function (tab) {
        tab.classList.toggle(
          "on",
          tab.dataset.tab === (mode === "register" ? "up" : "in"),
        );
      });
      var passwordInput = $('input[name="password"]', $("#account"));
      if (passwordInput) {
        passwordInput.setAttribute(
          "autocomplete",
          mode === "register" ? "new-password" : "current-password",
        );
        if (mode === "register") passwordInput.minLength = 8;
        else passwordInput.removeAttribute("minlength");
      }
    }
    if ($("#nameRow")) {
      $("#nameRow").hidden = mode !== "register";
      var nameInput = $("input", $("#nameRow"));
      if (nameInput) nameInput.required = mode === "register";
    }
    if ($("#acctGo")) {
      $("#acctGo").textContent =
        mode === "register" ? "Create account" : "Log in";
    }
  }

  function updateAccountUI() {
    var signedIn = Boolean(sessionUser);
    if ($("#accountFields")) $("#accountFields").hidden = signedIn;
    if ($("#accountSession")) $("#accountSession").hidden = !signedIn;
    if ($("#accountMessage")) $("#accountMessage").textContent = "";
    if ($("#adminDashboard")) {
      $("#adminDashboard").hidden =
        !signedIn ||
        (sessionUser.role !== "owner" && sessionUser.role !== "admin");
    }
    if (signedIn) {
      if ($("#accountUserName")) $("#accountUserName").textContent = sessionUser.full_name;
      if ($("#accountUserEmail")) $("#accountUserEmail").textContent = sessionUser.email;
      if ($("#checkoutAccount")) {
        $("#checkoutAccount").textContent =
          "Ordering as " + sessionUser.full_name + " (" + sessionUser.email + ")";
      }
      if ($("#acct")) $("#acct").setAttribute("aria-label", "Account: " + sessionUser.full_name);
    } else {
      if ($("#acct")) $("#acct").setAttribute("aria-label", "Account");
      if ($("#checkoutAccount")) $("#checkoutAccount").textContent = "";
    }
  }

  async function requestJson(url, options) {
    var response = await fetch(url, Object.assign({
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    }, options || {}));
    var payload;
    try {
      payload = await response.json();
    } catch (error) {
      throw new Error("The server returned an invalid response. Please try again.");
    }
    if (!response.ok) {
      var requestError = new Error(
        payload && payload.error ? payload.error : "The request could not be completed.",
      );
      requestError.status = response.status;
      throw requestError;
    }
    return payload;
  }

  async function refreshSession() {
    if (window.location.protocol === "file:") return;
    try {
      var data = await requestJson("./api/auth.php?action=session");
      sessionUser = data.authenticated ? data.user : null;
      csrfToken = data.csrf_token || "";
      updateAccountUI();
      var authMode = new URLSearchParams(window.location.search).get("auth");
      if (authMode === "login" || (authMode === "required" && !sessionUser)) {
        if ($("#accountMessage")) {
          $("#accountMessage").textContent =
            authMode === "required"
              ? "Please log in with an administrator account to open the dashboard."
              : "";
        }
        setAccountMode("login");
        openOverlay($("#account"));
      }
    } catch (error) {
      if ($("#accountMessage")) $("#accountMessage").textContent = error.message;
    }
  }

  function setSelectedSize(size, label) {
    selectedSize = { value: size, label: label };
    if ($("#productSizeChoices")) {
      $$(".size-choice", $("#productSizeChoices")).forEach(function (button) {
        var selected = button.dataset.size === size;
        button.classList.toggle("selected", selected);
        button.setAttribute("aria-pressed", String(selected));
      });
    }
    if ($("#selectedSizeLabel")) $("#selectedSizeLabel").textContent = "Selected: " + label;
    if ($("#productOptionsError")) $("#productOptionsError").textContent = "";
  }

  function renderSizeReference(isShoes) {
    var head = $("#sizeReferenceHead"),
      body = $("#sizeReferenceBody"),
      choices = $("#productSizeChoices");
    if (!head || !body || !choices) return;
    head.replaceChildren();
    body.replaceChildren();
    choices.replaceChildren();

    var headers = isShoes
      ? ["PH size", "EU size", "Foot length"]
      : ["Size", "Chest (cm)", "Waist (cm)", "Height (cm)"];
    var headerRow = document.createElement("tr");
    headers.forEach(function (label) {
      var cell = document.createElement("th");
      cell.scope = "col";
      cell.textContent = label;
      headerRow.appendChild(cell);
    });
    head.appendChild(headerRow);

    var references = isShoes ? shoeSizeReference : uniformSizeReference;
    references.forEach(function (reference) {
      var label = isShoes
        ? "PH " + reference.size + " (EU " + reference.eu + " · " + reference.length + ")"
        : reference.label;
      var choice = document.createElement("button");
      choice.type = "button";
      choice.className = "size-choice";
      choice.dataset.size = reference.size;
      choice.dataset.label = label;
      choice.setAttribute("aria-pressed", "false");
      choice.textContent = isShoes ? "PH " + reference.size : reference.label;
      choice.addEventListener("click", function () {
        setSelectedSize(choice.dataset.size, choice.dataset.label);
      });
      choices.appendChild(choice);

      var row = document.createElement("tr"),
        sizeCell = document.createElement("td");
      sizeCell.textContent = isShoes ? "PH " + reference.size : reference.label;
      row.appendChild(sizeCell);
      if (isShoes) {
        var referenceCell = document.createElement("td"),
          lengthCell = document.createElement("td");
        referenceCell.textContent = "EU " + reference.eu;
        lengthCell.textContent = reference.length;
        row.appendChild(referenceCell);
        row.appendChild(lengthCell);
      } else {
        ["chest", "waist", "height"].forEach(function (measurement) {
          var measurementCell = document.createElement("td");
          measurementCell.textContent = reference[measurement];
          row.appendChild(measurementCell);
        });
      }
      body.appendChild(row);
    });
    if ($("#uniformSizeNote")) $("#uniformSizeNote").hidden = isShoes;
  }

  function showGalleryImage() {
    var image = $("#productDetailImage"),
      fallback = $("#productGalleryFallback"),
      current = galleryImages[galleryIndex];
    if (!image || !fallback || !activeProduct) return;
    if ($("#galleryCaption")) {
      $("#galleryCaption").textContent = galleryIndex === 0 ? "Front view" : "Back view";
    }
    fallback.hidden = true;
    image.hidden = false;
    image.alt = activeProduct.name + " " + ($("#galleryCaption") ? $("#galleryCaption").textContent.toLowerCase() : "view");
    image.onerror = function () {
      image.hidden = true;
      fallback.hidden = false;
      var icon = $("i", fallback);
      if (icon) icon.className = "fa-solid fa-" + (activeProduct.type === "Shoes" ? "shoe-prints" : "shirt");
    };
    image.src = current || "";
    if (!current) {
      image.hidden = true;
      fallback.hidden = false;
    }
    if ($("#productOptions")) {
      $$("[data-gallery-step]", $("#productOptions")).forEach(function (button) {
        button.hidden = galleryImages.length < 2;
      });
    }
  }

  function openProductOptions(card) {
    if (!card) return;
    activeProduct = {
      sku: card.dataset.sku,
      name: card.dataset.name,
      price: Number(card.dataset.price),
      type: card.dataset.type,
      material: card.dataset.material || "",
    };
    selectedSize = null;
    galleryImages = [card.dataset.front, card.dataset.back].filter(Boolean);
    galleryIndex = 0;
    if ($("#productOptionsName")) $("#productOptionsName").textContent = activeProduct.name;
    if ($("#productDetailCategory") && $(".card-category", card)) {
      $("#productDetailCategory").textContent = $(".card-category", card).textContent;
    }
    if ($("#productDetailPrice")) $("#productDetailPrice").textContent = formatPrice(activeProduct.price);
    if ($("#selectedSizeLabel")) $("#selectedSizeLabel").textContent = "Select one to continue";
    if ($("#productQuantity")) $("#productQuantity").value = "1";
    if ($("#productOptionsError")) $("#productOptionsError").textContent = "";
    if ($("#productMaterials")) {
      $("#productMaterials").replaceChildren();
      activeProduct.material.split(",").forEach(function (material) {
        var text = material.trim();
        if (!text) return;
        var chip = document.createElement("span"),
          icon = document.createElement("i");
        chip.className = "material-chip";
        icon.className = "fa-solid fa-leaf";
        icon.setAttribute("aria-hidden", "true");
        chip.appendChild(icon);
        chip.appendChild(document.createTextNode(text));
        $("#productMaterials").appendChild(chip);
      });
    }
    renderSizeReference(activeProduct.type === "Shoes");
    showGalleryImage();
    openOverlay($("#productOptions"));
  }

  window.openCartModal = function (button) {
    var card = button && button.closest(".product-card");
    if (card) openProductOptions(card);
  };

  if ($("#productOptionsForm")) {
    $("#productOptionsForm").addEventListener("submit", function (event) {
      event.preventDefault();
      var quantity = Number($("#productQuantity") ? $("#productQuantity").value : 1);
      if (!activeProduct || !selectedSize) {
        if ($("#productOptionsError")) $("#productOptionsError").textContent = "Choose a size to continue.";
        return;
      }
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
        if ($("#productOptionsError")) {
          $("#productOptionsError").textContent =
            "Enter a whole-number quantity between 1 and 999.";
        }
        return;
      }

      var existing = cart.find(function (item) {
        return item.sku === activeProduct.sku && item.size === selectedSize.value;
      });
      if (existing && existing.quantity + quantity > 999) {
        if ($("#productOptionsError")) {
          $("#productOptionsError").textContent =
            "A maximum of 999 units can be ordered per size.";
        }
        return;
      }
      if (existing) existing.quantity += quantity;
      else {
        cart.push({
          sku: activeProduct.sku,
          name: activeProduct.name,
          price: activeProduct.price,
          quantity: quantity,
          size: selectedSize.value,
          sizeLabel: selectedSize.label,
        });
      }
      saveCart();
      renderCart();
      closeOverlays();
      showToast(activeProduct.name + " added to your cart.");
      activeProduct = null;
    });
  }

  $$("[data-gallery-step]").forEach(function (button) {
    button.addEventListener("click", function () {
      if (galleryImages.length < 2) return;
      galleryIndex =
        (galleryIndex + Number(button.dataset.galleryStep) + galleryImages.length) %
        galleryImages.length;
      showGalleryImage();
    });
  });

  $$("[data-open]").forEach(function (button) {
    button.addEventListener("click", function (event) {
      event.preventDefault();
      setMenu(false);
      var overlay = $("#" + button.dataset.open);
      if (overlay) {
        if (overlay.id === "quote" && cart.length) {
          var message = $('textarea[name="msg"]', overlay);
          if (message && !message.value.trim()) {
            message.value = cart
              .map(function (item) {
                return (
                  item.name +
                  (item.size ? " (" + item.size + ")" : "") +
                  " × " +
                  item.quantity
                );
              })
              .join("\n");
          }
        }
        openOverlay(overlay);
      }
    });
  });

  $$("[data-close]").forEach(function (button) {
    button.addEventListener("click", closeOverlays);
  });
  $$(".ov").forEach(function (overlay) {
    overlay.setAttribute("aria-hidden", "true");
    overlay.addEventListener("click", function (event) {
      if (event.target === overlay) closeOverlays();
    });
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      closeOverlays();
      setMenu(false);
      fmSet(false);
    }
  });

  if ($("#q")) {
    $("#q").addEventListener("input", function () {
      var query = this.value.trim().toLowerCase(),
        results = $("#sr");
      if (!results) return;
      results.replaceChildren();
      if (!query) return;

      var matches = $$(".product-card").filter(function (card) {
        return (
          card.dataset.name.toLowerCase().includes(query) ||
          ($(".card-category", card) &&
            $(".card-category", card).textContent.toLowerCase().includes(query))
        );
      });
      if (!matches.length) {
        var empty = document.createElement("p");
        empty.textContent = "No matching products found.";
        results.appendChild(empty);
        return;
      }

      matches.forEach(function (card) {
        var row = document.createElement("div"),
          name = document.createElement("b"),
          price = document.createElement("span"),
          add = document.createElement("button");
        row.className = "search-result";
        name.textContent = card.dataset.name;
        price.textContent = formatPrice(Number(card.dataset.price));
        add.type = "button";
        add.className = "pill";
        add.textContent = "Choose";
        add.addEventListener("click", function () {
          closeOverlays();
          openProductOptions(card);
        });
        row.appendChild(name);
        row.appendChild(price);
        row.appendChild(add);
        results.appendChild(row);
      });
    });
  }

  function showImageFallback(image) {
    var wrap = image.closest(".card-image-wrap"),
      card = image.closest(".product-card");
    if (!wrap || !card) return;
    var isShoes = card.dataset.type === "Shoes";
    image.remove();
    if ($("img", wrap)) return;
    wrap.classList.add("image-unavailable");
    var fallback = document.createElement("span"),
      icon = document.createElement("i");
    fallback.className = "image-fallback";
    fallback.setAttribute("aria-hidden", "true");
    icon.className = "fa-solid fa-" + (isShoes ? "shoe-prints" : "shirt");
    fallback.appendChild(icon);
    wrap.appendChild(fallback);
  }

  $$(".product-card .card-image-wrap img").forEach(function (image) {
    image.addEventListener("error", function () {
      showImageFallback(image);
    });
    if (image.complete && image.naturalWidth === 0) showImageFallback(image);
  });

  $$(".product-card .card-desc").forEach(function (note) {
    var icon = $("i", note);
    if (icon) {
      note.replaceChildren(icon, document.createTextNode(" Stock confirmed at checkout"));
    }
  });

  if ($("#quote") && $("form.box", $("#quote"))) {
    $("form.box", $("#quote")).addEventListener("submit", function (event) {
      event.preventDefault();
      if (!this.checkValidity()) {
        this.reportValidity();
        return;
      }
      showToast("The quote form is ready, but request delivery is not configured.");
    });
  }

  $$("[data-tab]").forEach(function (tab) {
    tab.addEventListener("click", function () {
      setAccountMode(tab.dataset.tab === "up" ? "register" : "login");
    });
  });

  /* Floating action menu */
  var fm = $("#fm"),
    fi = $("#finfo"),
    pinned = null,
    INFO = {
      call: [
        "Call us",
        "Mon to Sat, 8 AM to 6 PM",
        "+63 900 000 0000",
        "tel:+639000000000",
      ],
      msg: [
        "Email us",
        "We reply within one business day.",
        "hello@example.com",
        "mailto:hello@example.com",
      ],
      share: [
        "Share this page",
        "Copy or share the link with your team.",
        "Share now",
        "#",
      ],
    };
  var fabs = $(".fabs"),
    hideT;

  function fmSet(o) {
    if (!fm || !fabs || !fi) return;
    fm.classList.toggle("open", o);
    fabs.classList.toggle("menu-open", o);
    if ($("#fmMain")) $("#fmMain").setAttribute("aria-expanded", String(o));
    if (!o) {
      fi.classList.remove("show");
      pinned = null;
    }
  }

  function bubble(b) {
    if (!fi || !INFO[b.dataset.info]) return;
    var t = INFO[b.dataset.info],
      a = $("a", fi),
      r = b.getBoundingClientRect();
    if ($("b", fi)) $("b", fi).textContent = t[0];
    if ($("span", fi)) $("span", fi).textContent = t[1];
    if (a) {
      a.textContent = t[2];
      a.href = t[3];
      a.dataset.act = b.dataset.info;
    }
    fi.style.top = r.top + r.height / 2 + "px";
    fi.style.right = window.innerWidth - r.left + 16 + "px";
    fi.classList.add("show");
  }

  if ($("#fmMain")) {
    $("#fmMain").addEventListener("click", function (e) {
      e.stopPropagation();
      fmSet(!fm.classList.contains("open"));
    });
  }

  $$(".fm-list .fb").forEach(function (b) {
    b.addEventListener("pointerenter", function (e) {
      if (e.pointerType === "mouse" && !pinned) bubble(b);
    });
    b.addEventListener("pointerleave", function (e) {
      if (e.pointerType === "mouse" && !pinned) {
        window.clearTimeout(hideT);
        hideT = window.setTimeout(function () {
          if (fi) fi.classList.remove("show");
        }, 250);
      }
    });
    b.addEventListener("click", function (e) {
      e.stopPropagation();
      if (b.dataset.info === "share") {
        if (fi) fi.classList.remove("show");
        pinned = null;
        doShare();
        return;
      }
      pinned = b;
      bubble(b);
    });
  });

  if (fi) {
    fi.addEventListener("pointerenter", function () {
      window.clearTimeout(hideT);
    });
    fi.addEventListener("pointerleave", function (e) {
      if (e.pointerType === "mouse" && !pinned) {
        hideT = window.setTimeout(function () {
          fi.classList.remove("show");
        }, 250);
      }
    });
    var fiLink = $("a", fi);
    if (fiLink) {
      fiLink.addEventListener("click", function (e) {
        if (this.dataset.act !== "share") return;
        e.preventDefault();
        fmSet(false);
        doShare();
      });
    }
  }

  function copyText(t) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(t);
    }
    return new Promise(function (ok, no) {
      var ta = document.createElement("textarea");
      ta.value = t;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;top:-100px;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy") ? ok() : no();
      } catch (err) {
        no(err);
      }
      ta.remove();
    });
  }

  function copyLink(u) {
    copyText(u).then(
      function () {
        showToast("Link copied");
      },
      function () {
        window.prompt("Copy this link:", u);
      },
    );
  }

  function doShare() {
    var u = window.location.href.split("#")[0];
    if (navigator.share) {
      navigator.share({ title: document.title, url: u }).catch(function (err) {
        if (!err || err.name !== "AbortError") copyLink(u);
      });
    } else {
      copyLink(u);
    }
  }

  document.addEventListener("click", function (e) {
    if (!e.target.closest("#fm, #finfo")) fmSet(false);
  });

  /* Showcase slides & stacked words */
  var showcaseSlides = document.querySelectorAll(".ab-showcase-slides img.slot");
  var showcaseWords = document.querySelectorAll(".ab-stack-words span");
  if (showcaseSlides.length > 0 && showcaseWords.length === showcaseSlides.length) {
    var slideIdx = 0;
    function setShowcaseSlide(nextIdx) {
      showcaseSlides[slideIdx].classList.remove("active");
      showcaseWords[slideIdx].classList.remove("active");
      slideIdx = nextIdx;
      showcaseSlides[slideIdx].classList.add("active");
      showcaseWords[slideIdx].classList.add("active");
    }
    var showcaseTimer = window.setInterval(function () {
      setShowcaseSlide((slideIdx + 1) % showcaseSlides.length);
    }, 4200);
    showcaseWords.forEach(function (word, idx) {
      word.addEventListener("mouseenter", function () {
        setShowcaseSlide(idx);
      });
      word.addEventListener("click", function () {
        window.clearInterval(showcaseTimer);
        setShowcaseSlide(idx);
      });
    });
  }

  /* Makers slideshow */
  var reel = document.querySelector(".about-page [data-makers-slideshow]");
  if (reel) {
    var slides = reel.querySelectorAll(".ab-ppl-aes-slide, .ab-makers-slide");
    var dots = reel.querySelectorAll("[data-aes-dot]");
    var labelEl = reel.querySelector("[data-aes-label]");
    var prevBtn = reel.querySelector("[data-aes-prev]");
    var nextBtn = reel.querySelector("[data-aes-next]");
    if (slides.length) {
      var idx = 0;
      var timer = null;

      function renderSlide(next) {
        idx = (next + slides.length) % slides.length;
        slides.forEach(function (slide, i) {
          slide.classList.toggle("is-active", i === idx);
        });
        dots.forEach(function (dot, i) {
          dot.classList.toggle("is-active", i === idx);
        });
        var active = slides[idx];
        if (labelEl && active) {
          labelEl.textContent = active.getAttribute("data-aes-caption") || "";
        }
      }

      function startAuto() {
        window.clearInterval(timer);
        if (slides.length > 1) {
          timer = window.setInterval(function () {
            renderSlide(idx + 1);
          }, 3800);
        }
      }

      dots.forEach(function (dot) {
        dot.addEventListener("click", function () {
          var target = parseInt(dot.getAttribute("data-aes-dot"), 10);
          if (!isNaN(target)) {
            renderSlide(target);
            startAuto();
          }
        });
      });

      if (prevBtn) {
        prevBtn.addEventListener("click", function () {
          renderSlide(idx - 1);
          startAuto();
        });
      }

      if (nextBtn) {
        nextBtn.addEventListener("click", function () {
          renderSlide(idx + 1);
          startAuto();
        });
      }

      renderSlide(0);
      startAuto();
    }
  }

  /* Locations scroll reveal */
  var locSection = document.querySelector(".about-page .ab-locations-section, #locations, [data-locations-reveal]");
  if (locSection) {
    if (locSection.hasAttribute("data-locations-reveal")) {
      if (!("IntersectionObserver" in window)) {
        locSection.classList.add("is-visible");
      } else {
        var sectionObserver = new IntersectionObserver(
          function (entries, obs) {
            entries.forEach(function (entry) {
              if (entry.isIntersecting) {
                entry.target.classList.add("is-visible");
                obs.unobserve(entry.target);
              }
            });
          },
          { threshold: 0.18 },
        );
        sectionObserver.observe(locSection);
      }
    }

    var targets = locSection.querySelectorAll(
      "[data-locations-reveal], .lbl, h2, h3, p, .ab-loc-card, .ab-loc-item, .card, article, .btn, a",
    );
    var items = targets.length ? Array.prototype.slice.call(targets) : [locSection];

    items.forEach(function (el, i) {
      el.classList.add("loc-reveal");
      el.style.transitionDelay = Math.min(i * 75, 450) + "ms";
    });

    if (!("IntersectionObserver" in window)) {
      items.forEach(function (el) {
        el.classList.add("is-inview");
      });
    } else {
      var itemObserver = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-inview");
              itemObserver.unobserve(entry.target);
            }
          });
        },
        {
          threshold: 0.14,
          rootMargin: "0px 0px -40px 0px",
        },
      );
      items.forEach(function (el) {
        itemObserver.observe(el);
      });
    }
  }

  renderCart();
  refreshSession();
})();
