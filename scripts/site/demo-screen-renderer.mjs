// Self-contained browser-executable UI tree + Pixel 9 Pro screenshot renderer for /demo/index.html.

export function createDemoUiTree(state, options) {
  const opts = options || {};
  const includeUnmerged = Boolean(opts.includeComposeUnmerged);
  const maxDepth = Math.max(1, Math.min(40, Number(opts.maxDepth) || 18));

  const ordersTable = state.databases["shop_room.db"].tables.checkout_orders;
  const dirtyRow = ordersTable.rows.find((row) => row[0] === "ORD-2025-8841");
  const discountCents = dirtyRow ? Number(dirtyRow[3]) : -9900;
  const syncState = dirtyRow ? String(dirtyRow[4]) : "PENDING_LOCK";
  const hasMock200 = state.networkRecords.some(
    (rec) => rec.mocked && rec.url.includes("/api/v1/profile") && rec.statusCode === 200,
  );
  const discountLabel =
    discountCents < 0
      ? `Discount (dirty cache): -$${Math.abs(discountCents / 100).toFixed(2)}`
      : `Discount applied: -$${(discountCents / 100).toFixed(2)}`;
  const totalDollars = Math.max(0, (24900 - Math.max(0, discountCents)) / 100).toFixed(2);
  const authText = hasMock200
    ? "Session recovered (200 OK Mock active)"
    : "401 TOKEN_EXPIRED · refresh_token empty in mmkv.default";

  const vNode = (className, bounds, extra) => ({
    framework: "view",
    className,
    bounds,
    visible: true,
    enabled: true,
    ...extra,
  });
  const cNode = (role, testTag, bounds, extra) => ({
    framework: "compose",
    role,
    ...(testTag ? { testTag } : {}),
    bounds,
    visible: true,
    enabled: true,
    ...extra,
  });

  const roots = [
    vNode("com.android.internal.policy.DecorView", [0, 0, 1080, 2400], {
      children: [
        vNode("android.widget.LinearLayout", [0, 0, 1080, 2400], {
          resourceId: "android:id/content",
          children: [
            vNode("com.google.android.material.appbar.MaterialToolbar", [0, 104, 1080, 256], {
              resourceId: "com.acme.shop.debug:id/top_app_bar",
              children: [
                vNode("android.widget.TextView", [56, 148, 680, 212], {
                  resourceId: "com.acme.shop.debug:id/toolbar_title",
                  text: "Checkout · Acme Shop",
                }),
                vNode("android.widget.ImageButton", [932, 132, 1044, 228], {
                  resourceId: "com.acme.shop.debug:id/btn_help",
                  contentDescription: "Debug Help",
                  clickable: true,
                }),
              ],
            }),
            vNode("androidx.compose.ui.platform.ComposeView", [0, 256, 1080, 2168], {
              resourceId: "com.acme.shop.debug:id/checkout_compose_host",
              children: [
                cNode("Column", "checkout_scroll_root", [0, 256, 1080, 2168], {
                  children: [
                    cNode("Alert", "token_error_banner", [48, 296, 1032, 476], {
                      text: authText,
                      children: [
                        cNode("Text", null, [84, 328, 724, 444], { text: authText }),
                        cNode("Button", "login_submit_btn", [756, 342, 996, 430], {
                          id: "compose_login_submit_btn",
                          text: hasMock200 ? "Verified" : "Re-Login",
                          clickable: true,
                        }),
                      ],
                    }),
                    cNode("Card", "promo_banner_card", [48, 512, 1032, 708], {
                      text: `SPRING20 · Room ${syncState} (${discountCents}c)`,
                      clickable: true,
                      children: includeUnmerged
                        ? [
                            cNode("SemanticsNode", "promo_badge_icon", [84, 548, 320, 608], {
                              text: "SPRING20",
                            }),
                            cNode("SemanticsNode", "promo_sync_caption", [84, 620, 880, 676], {
                              text: syncState,
                            }),
                          ]
                        : [],
                    }),
                    cNode("List", "cart_items_card", [48, 744, 1032, 1340], {
                      children: [
                        cNode("ListItem", "cart_item_buds", [84, 836, 996, 1048], {
                          text: "Pixel Buds Pro 2 · Qty 1 · $199.00",
                          clickable: true,
                        }),
                        cNode("ListItem", "cart_item_charger", [84, 1084, 996, 1296], {
                          text: "USB-C GaN 65W Charger · Qty 1 · $50.00",
                          clickable: true,
                        }),
                      ],
                    }),
                    cNode("Summary", "order_summary_card", [48, 1376, 1032, 1816], {
                      children: [
                        cNode("Text", "order_subtotal_text", [84, 1436, 996, 1512], {
                          text: "Subtotal: $249.00",
                        }),
                        cNode("Text", "order_discount_text", [84, 1544, 996, 1620], {
                          text: discountLabel,
                        }),
                        cNode("Text", "order_total_text", [84, 1676, 996, 1772], {
                          text: `Total: $${totalDollars}`,
                        }),
                      ],
                    }),
                    cNode("Button", "btn_pay_now", [48, 1884, 1032, 2036], {
                      id: "compose_btn_pay_now",
                      text: `Pay Now · $${totalDollars}`,
                      clickable: true,
                      focused: true,
                      children: includeUnmerged
                        ? [
                            cNode("SemanticsNode", "btn_pay_label", [260, 1930, 820, 1994], {
                              text: `Pay Now · $${totalDollars}`,
                            }),
                          ]
                        : [],
                    }),
                  ],
                }),
              ],
            }),
            vNode(
              "com.google.android.material.bottomnavigation.BottomNavigationView",
              [0, 2168, 1080, 2400],
              {
                resourceId: "com.acme.shop.debug:id/bottom_nav",
                children: [
                  vNode("android.widget.FrameLayout", [36, 2196, 360, 2348], {
                    text: "Home",
                    clickable: true,
                  }),
                  vNode("android.widget.FrameLayout", [360, 2196, 720, 2348], {
                    text: "Cart (2)",
                    clickable: true,
                    selected: true,
                  }),
                  vNode("android.widget.FrameLayout", [720, 2196, 1044, 2348], {
                    text: "Profile",
                    clickable: true,
                  }),
                ],
              },
            ),
          ],
        }),
      ],
    }),
  ];

  let totalNodes = 0;
  function prune(node, depth) {
    totalNodes += 1;
    const prefix =
      node.framework === "compose" ? "compose" : node.framework === "flutter" ? "flutter" : "view";
    const out = { id: node.id || `${prefix}_${totalNodes}`, ...node };
    if (depth >= maxDepth || !node.children?.length) {
      out.children = [];
      return out;
    }
    out.children = node.children.map((child) => prune(child, depth + 1));
    return out;
  }

  const prunedRoots = roots.map((root) => prune(root, 1));
  return {
    foregroundActivity: state.foregroundActivity,
    captureDurationMs: 4,
    maxDepth,
    onlyVisible: opts.onlyVisible !== false,
    includeComposeUnmerged: includeUnmerged,
    totalNodes,
    composeDetected: true,
    flutterDetected: false,
    roots: prunedRoots,
  };
}

export function renderAndroidScreenBlob(state) {
  const ordersTable = state.databases["shop_room.db"].tables.checkout_orders;
  const dirtyRow = ordersTable.rows.find((row) => row[0] === "ORD-2025-8841");
  const discountCents = dirtyRow ? Number(dirtyRow[3]) : -9900;
  const syncState = dirtyRow ? String(dirtyRow[4]) : "PENDING_LOCK";
  const hasMock200 = state.networkRecords.some(
    (rec) => rec.mocked && rec.url.includes("/api/v1/profile") && rec.statusCode === 200,
  );
  const totalDollars = Math.max(0, (24900 - Math.max(0, discountCents)) / 100).toFixed(2);
  const isDirty = discountCents < 0 || syncState !== "SYNCED";

  function fallbackSvgBlob() {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="1200" viewBox="0 0 540 1200"><rect width="540" height="1200" fill="#0d1117"/><rect y="52" width="540" height="76" fill="#161b22"/><text x="28" y="98" fill="#f0f6fc" font-family="sans-serif" font-size="22" font-weight="700">Checkout · Acme Shop</text><rect x="24" y="148" width="492" height="90" rx="14" fill="${hasMock200 ? "#122b20" : "#30161c"}" stroke="${hasMock200 ? "#22c55e" : "#f43f5e"}"/><text x="42" y="186" fill="#ffffff" font-family="sans-serif" font-size="15" font-weight="700">${hasMock200 ? "Mock 200 OK Active" : "401 TOKEN_EXPIRED"}</text><rect x="24" y="942" width="492" height="76" rx="16" fill="#2563eb"/><text x="270" y="988" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="20" font-weight="700">Pay Now · $${totalDollars}</text></svg>`;
    return Promise.resolve(new Blob([svg], { type: "image/svg+xml" }));
  }

  try {
    const canvas = document.createElement("canvas");
    canvas.width = 540;
    canvas.height = 1200;
    const ctx = canvas.getContext("2d");
    if (!ctx) return fallbackSvgBlob();

    const sans = "-apple-system, BlinkMacSystemFont, sans-serif";
    const mono = "ui-monospace, Menlo, monospace";
    const rr = (x, y, w, h, r, fill, stroke) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    };
    const txt = (str, x, y, color, font, align = "left") => {
      ctx.fillStyle = color;
      ctx.font = font;
      ctx.textAlign = align;
      ctx.fillText(str, x, y);
    };

    // Status bar + TopAppBar (0.5x scale of 1080x2400)
    ctx.fillStyle = "#0b0f17";
    ctx.fillRect(0, 0, 540, 1200);
    ctx.fillStyle = "#0f1520";
    ctx.fillRect(0, 0, 540, 52);
    txt("10:18", 28, 33, "#cbd5e1", `600 15px ${sans}`);
    txt("5G  94%", 512, 33, "#cbd5e1", `600 15px ${sans}`, "right");
    rr(246, 16, 48, 16, 8, "#020617", "#1e293b");

    ctx.fillStyle = "#111827";
    ctx.fillRect(0, 52, 540, 76);
    txt("Checkout · Acme Shop", 28, 98, "#f8fafc", `700 22px ${sans}`);
    rr(466, 66, 56, 48, 12, "#1e293b", "#334155");
    txt("?", 494, 96, "#94a3b8", `700 18px ${mono}`, "center");

    // token_error_banner + login_submit_btn
    rr(
      24,
      148,
      492,
      90,
      16,
      hasMock200 ? "#0f291e" : "#2d141b",
      hasMock200 ? "#22c55e" : "#f43f5e",
    );
    txt(
      hasMock200 ? "Session Recovered (Mock 200)" : "Session Expired · 401",
      42,
      181,
      hasMock200 ? "#86efac" : "#fda4af",
      `700 15px ${sans}`,
    );
    txt(
      hasMock200 ? "GET /api/v1/profile -> 200 OK" : 'mmkv.default["refresh_token"] == ""',
      42,
      207,
      "#cbd5e1",
      `400 12px ${mono}`,
    );
    rr(378, 171, 120, 44, 12, hasMock200 ? "#16a34a" : "#e11d48", null);
    txt(hasMock200 ? "Verified" : "Re-Login", 438, 198, "#ffffff", `700 14px ${sans}`, "center");

    // promo_banner_card
    rr(24, 256, 492, 98, 16, isDirty ? "#261f10" : "#151f38", isDirty ? "#f59e0b" : "#3b82f6");
    rr(42, 274, 108, 28, 8, isDirty ? "#78350f" : "#1d4ed8", null);
    txt("SPRING20", 96, 293, isDirty ? "#fde68a" : "#dbeafe", `700 12px ${mono}`, "center");
    txt(`Room checkout_orders · ${syncState}`, 42, 330, "#f8fafc", `600 15px ${sans}`);
    txt(
      `discount_cents=${discountCents}`,
      498,
      293,
      isDirty ? "#fbbf24" : "#93c5fd",
      `600 13px ${mono}`,
      "right",
    );

    // cart_items_card
    rr(24, 372, 492, 298, 18, "#111827", "#1f2937");
    txt("CART ITEMS (2)", 42, 402, "#94a3b8", `700 12px ${mono}`);
    const items = [
      [418, "BUDS", "#38bdf8", "Pixel Buds Pro 2", "SKU-BUDS-P2 · Qty 1", "$199.00"],
      [542, "65W", "#c084fc", "USB-C GaN 65W Charger", "SKU-GAN-65W · Qty 1", "$50.00"],
    ];
    for (const [y, badge, accent, title, sub, price] of items) {
      rr(42, y, 456, 106, 14, "#162032", "#263349");
      rr(58, y + 16, 74, 74, 12, "#1e293b", accent);
      txt(badge, 95, y + 58, accent, `700 13px ${mono}`, "center");
      txt(title, 148, y + 44, "#f8fafc", `600 16px ${sans}`);
      txt(sub, 148, y + 70, "#94a3b8", `400 13px ${sans}`);
      txt(price, 480, y + 58, "#f8fafc", `700 16px ${mono}`, "right");
    }

    // order_summary_card
    rr(24, 688, 492, 220, 18, "#111827", "#1f2937");
    txt("Subtotal", 44, 744, "#cbd5e1", `500 16px ${sans}`);
    txt("$249.00", 494, 744, "#cbd5e1", `600 16px ${mono}`, "right");
    txt(
      isDirty ? "Discount (dirty cache)" : "Discount",
      44,
      796,
      isDirty ? "#fbbf24" : "#86efac",
      `500 16px ${sans}`,
    );
    const discVal =
      discountCents < 0
        ? `-$${Math.abs(discountCents / 100).toFixed(2)} (!)`
        : `-$${(discountCents / 100).toFixed(2)}`;
    txt(discVal, 494, 796, isDirty ? "#fbbf24" : "#86efac", `600 16px ${mono}`, "right");
    ctx.strokeStyle = "#1f2937";
    ctx.beginPath();
    ctx.moveTo(44, 822);
    ctx.lineTo(494, 822);
    ctx.stroke();
    txt("Total", 44, 872, "#ffffff", `700 20px ${sans}`);
    txt(`$${totalDollars}`, 494, 872, "#ffffff", `700 22px ${mono}`, "right");

    // btn_pay_now + BottomNavigationView
    rr(24, 942, 492, 76, 18, "#2563eb", "#60a5fa");
    txt(`Pay Now · $${totalDollars}`, 270, 987, "#ffffff", `700 20px ${sans}`, "center");

    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 1084, 540, 116);
    rr(198, 1104, 144, 48, 24, "#1d4ed8", null);
    txt("Home", 99, 1134, "#94a3b8", `600 14px ${sans}`, "center");
    txt("Cart (2)", 270, 1134, "#ffffff", `600 14px ${sans}`, "center");
    txt("Profile", 441, 1134, "#94a3b8", `600 14px ${sans}`, "center");
    rr(190, 1178, 160, 6, 3, "#475569", null);

    return new Promise((resolve) => {
      canvas.toBlob((blob) => {
        if (blob && blob.size > 0) resolve(blob);
        else fallbackSvgBlob().then(resolve);
      }, "image/png");
    });
  } catch {
    return fallbackSvgBlob();
  }
}
