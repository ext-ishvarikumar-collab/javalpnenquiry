(function () {
  var oldApp = document.getElementById("zepto-lpn-audit-app");
  if (oldApp) oldApp.remove();
  var oldZoom = document.getElementById("zepto-hover-zoom-box");
  if (oldZoom) oldZoom.remove();
  var oldStyle = document.getElementById("zepto-lpn-audit-style");
  if (oldStyle) oldStyle.remove();

  window.__ZEPTO_AUDIT_AUTH__ = window.__ZEPTO_AUDIT_AUTH__ || {
    token: null,
    cityId: "bb5bb05a-5c71-4038-b342-4f1aab72d9a6",
    locationId: "dfd4d259-b44b-42dd-82bc-1bae2e8a57d2",
    instanceId: "MH"
  };

  function isJwtToken(str) {
    if (typeof str !== "string") return false;
    var clean = str.split("Bearer ").join("").trim();
    var parts = clean.split(".");
    return parts.length === 3 && clean.indexOf("eyJ") === 0 && clean.length > 60;
  }

  function findJwtInString(raw) {
    if (typeof raw !== "string" || raw.indexOf("eyJ") === -1) return null;
    var start = raw.indexOf("eyJ");
    var end = start;
    while (end < raw.length) {
      var ch = raw.charAt(end);
      var ok =
        (ch >= "A" && ch <= "Z") ||
        (ch >= "a" && ch <= "z") ||
        (ch >= "0" && ch <= "9") ||
        ch === "-" ||
        ch === "_" ||
        ch === ".";
      if (!ok) break;
      end++;
    }
    var candidate = raw.slice(start, end);
    return isJwtToken(candidate) ? candidate : null;
  }

  function extractDigitsOnly(str) {
    var out = "";
    var s = String(str || "");
    for (var i = 0; i < s.length; i++) {
      if (s.charAt(i) >= "0" && s.charAt(i) <= "9") out += s.charAt(i);
    }
    return out;
  }

  // STRICT INDIAN MOBILE EXTRACTOR + FALLBACK (Starts with 6, 7, 8, or 9)
  function isValidIndianMobile(num) {
    return /^[6-9]\d{9}$/.test(String(num || "").trim());
  }

  function extractIndianMobile(raw, allowEmbeddedFallback) {
    if (!raw) return "";
    var s = String(raw).trim();
    if (!s) return "";

    // 1. Exact boundary match (handles +91, 91, 0, spaces, hyphens, underscores, emails)
    var boundedMatch = s.match(/(?:^|[^\d])(?:(?:\+|00)?91[\s\-_.]?|0)?([6-9]\d{9})(?:[^\d]|$)/);
    if (boundedMatch && isValidIndianMobile(boundedMatch[1])) {
      return boundedMatch[1];
    }

    // 2. Fallback on pure digits (e.g. 919876543210, 09876543210, or prefix/suffix attached in email)
    if (allowEmbeddedFallback !== false) {
      var digits = extractDigitsOnly(s);
      if (digits.length === 10 && isValidIndianMobile(digits)) {
        return digits;
      }
      if (digits.length === 11 && digits.charAt(0) === "0" && isValidIndianMobile(digits.slice(1))) {
        return digits.slice(1);
      }
      if (digits.length === 12 && digits.slice(0, 2) === "91" && isValidIndianMobile(digits.slice(2))) {
        return digits.slice(2);
      }
      // Avoid 13-digit epoch timestamps (e.g. 1765...) when scanning embedded digits
      if (digits.length >= 10 && digits.length !== 13) {
        var embMatch = digits.match(/(?:91)?([6-9]\d{9})/);
        if (embMatch && isValidIndianMobile(embMatch[1])) {
          return embMatch[1];
        }
      }
    }

    return "";
  }

  if (!window.__ZEPTO_AUDIT_HOOKED__) {
    window.__ZEPTO_AUDIT_HOOKED__ = true;

    var origFetch = window.fetch;
    window.fetch = async function () {
      try {
        var opts = arguments[1];
        var headers = opts && opts.headers;
        if (headers) {
          var getH = function (k) {
            return headers[k] || headers[k.toLowerCase()] || (typeof headers.get === "function" && headers.get(k));
          };
          var auth = getH("authorization") || getH("Authorization");
          var city = getH("x-city-id");
          var loc = getH("x-location-id");
          var inst = getH("x-instance-id");

          if (auth && typeof auth === "string" && auth.indexOf("eyJ") !== -1) {
            window.__ZEPTO_AUDIT_AUTH__.token = auth.split("Bearer ").join("").trim();
          }
          if (city) window.__ZEPTO_AUDIT_AUTH__.cityId = city;
          if (loc) window.__ZEPTO_AUDIT_AUTH__.locationId = loc;
          if (inst) window.__ZEPTO_AUDIT_AUTH__.instanceId = inst;
        }
      } catch (e) {}
      return origFetch.apply(this, arguments);
    };

    var origSetHeader = XMLHttpRequest.prototype.setRequestHeader;
    XMLHttpRequest.prototype.setRequestHeader = function (k, v) {
      if (k && v) {
        var low = k.toLowerCase();
        if (low === "authorization" && v.indexOf("eyJ") !== -1) {
          window.__ZEPTO_AUDIT_AUTH__.token = v.split("Bearer ").join("").trim();
        }
        if (low === "x-city-id") window.__ZEPTO_AUDIT_AUTH__.cityId = v;
        if (low === "x-location-id") window.__ZEPTO_AUDIT_AUTH__.locationId = v;
        if (low === "x-instance-id") window.__ZEPTO_AUDIT_AUTH__.instanceId = v;
      }
      return origSetHeader.apply(this, arguments);
    };
  }

  function extractLiveCredentials() {
    var cur = window.__ZEPTO_AUDIT_AUTH__;
    var token = cur.token;
    var cityId = cur.cityId;
    var locationId = cur.locationId;
    var instanceId = cur.instanceId;

    for (var i = 0; i < sessionStorage.length; i++) {
      var sv = sessionStorage.getItem(sessionStorage.key(i));
      var sFound = findJwtInString(sv);
      if (sFound) {
        token = sFound;
        break;
      }
    }

    for (var j = 0; j < localStorage.length; j++) {
      var lk = localStorage.key(j);
      var lv = localStorage.getItem(lk);
      if (!token) {
        var lFound = findJwtInString(lv);
        if (lFound) token = lFound;
      }
      if (lk.toLowerCase().indexOf("city") !== -1 && typeof lv === "string" && lv.length > 20) {
        var cClean = lv.split('"').join("").split("'").join("");
        if (cClean.indexOf("-") !== -1) cityId = cClean;
      }
      if (lk.toLowerCase().indexOf("location") !== -1 && typeof lv === "string" && lv.length > 20) {
        var lClean = lv.split('"').join("").split("'").join("");
        if (lClean.indexOf("-") !== -1) locationId = lClean;
      }
      if (lk.toLowerCase().indexOf("instance") !== -1 && typeof lv === "string" && lv.length < 20) {
        instanceId = lv.split('"').join("").split("'").join("");
      }
    }

    if (!token && document.cookie) {
      var cFound = findJwtInString(document.cookie);
      if (cFound) token = cFound;
    }

    window.__ZEPTO_AUDIT_AUTH__ = {
      token: token,
      cityId: cityId,
      locationId: locationId,
      instanceId: instanceId
    };
    return window.__ZEPTO_AUDIT_AUTH__;
  }

  var initialAuth = extractLiveCredentials();

  function getHeaders() {
    var auth = extractLiveCredentials();
    if (!auth.token) {
      throw new Error("Active session token nahi mila. Zepto WMS page ko ek baar refresh (F5) karein.");
    }
    return {
      "accept": "application/json",
      "accept-language": "en-GB,en-US;q=0.9,en;q=0.8",
      "authorization": auth.token,
      "priority": "u=1, i",
      "x-city-id": auth.cityId,
      "x-instance-id": auth.instanceId || "MH",
      "x-location-id": auth.locationId
    };
  }

  function extractRecordsArray(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    if (Array.isArray(raw.lpns)) return raw.lpns;
    if (Array.isArray(raw.items)) return raw.items;
    if (Array.isArray(raw.data)) return raw.data;
    if (Array.isArray(raw.packers)) return raw.packers;
    if (raw.data && Array.isArray(raw.data.items)) return raw.data.items;
    return [];
  }

  function extractOrderCodeFromRecord(rec) {
    if (!rec || typeof rec !== "object") return "";
    var direct =
      rec.orderCode ||
      rec.transferOrderCode ||
      (rec.order && rec.order.orderCode) ||
      (rec.order && rec.order.code) ||
      (rec.transferOrder && rec.transferOrder.orderCode) ||
      rec.orderNumber ||
      "";
    if (direct) return String(direct).trim();

    var vals = Object.values(rec);
    for (var i = 0; i < vals.length; i++) {
      var val = String(vals[i] || "").trim();
      var startsValid = val.indexOf("OLKO") === 0 || val.indexOf("SLKO") === 0 || val.indexOf("O") === 0 || val.indexOf("S") === 0;
      if (startsValid && val.length >= 11 && val.length <= 16 && val.indexOf(" ") === -1) {
        return val;
      }
    }
    return "";
  }

  var styleEl = document.createElement("style");
  styleEl.id = "zepto-lpn-audit-style";
  styleEl.textContent = [
    "@keyframes pinkWhiteShimmer { 0% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } 100% { background-position: 0% 50%; } }",
    ".pink-white-canvas { background: linear-gradient(125deg, #ffffff 0%, #fff1f5 28%, #fce7f3 52%, #fdf2f8 78%, #ffffff 100%); background-size: 250% 250%; animation: pinkWhiteShimmer 16s ease infinite; }",
    ".glass-panel { background: rgba(255, 255, 255, 0.92) !important; backdrop-filter: blur(22px) saturate(160%); -webkit-backdrop-filter: blur(22px) saturate(160%); border: 2px solid #f472b6 !important; box-shadow: 0 14px 36px rgba(219, 39, 119, 0.12); }",
    ".pink-input { background: #ffffff !important; border: 2px solid #ec4899 !important; color: #1e1b4b !important; font-weight: 800 !important; }",
    ".pink-input:focus { border-color: #be185d !important; box-shadow: 0 0 0 4px rgba(236, 72, 153, 0.22) !important; outline: none; }",
    ".mode-tab-btn { padding: 10px 22px; border-radius: 12px; font-weight: 800; font-size: 15px; cursor: pointer; border: 2px solid transparent; transition: all 0.15s ease; }",
    ".mode-tab-active { background: linear-gradient(135deg, #ec4899, #be185d); color: #ffffff; box-shadow: 0 4px 14px rgba(219, 39, 119, 0.3); }",
    ".mode-tab-inactive { background: #fdf2f8; color: #9d174d; border-color: #f9a8d4; }",
    ".sku-thumb-img { width: 68px; height: 68px; object-fit: contain; border-radius: 12px; border: 2px solid #ec4899; background: #ffffff; padding: 3px; cursor: zoom-in; transition: transform 0.18s ease, box-shadow 0.18s ease; display: block; margin: 0 auto; }",
    ".sku-thumb-img:hover { transform: scale(1.12); box-shadow: 0 6px 18px rgba(219, 39, 119, 0.45); border-color: #be185d; }",
    ".audit-bordered-table { width: 100%; border-collapse: collapse; text-align: left; border: 2.5px solid #ec4899; }",
    ".audit-bordered-table th { padding: 16px 18px; font-size: 15.5px; font-weight: 900; border: 1.5px solid #f472b6; border-bottom: 3px solid #db2777; white-space: nowrap; }",
    ".audit-bordered-table td { padding: 14px 18px; font-size: 15.5px; border: 1.5px solid #f9a8d4; border-bottom: 2px solid #f472b6; vertical-align: middle; }",
    ".audit-data-row { transition: background-color 0.12s ease; }",
    ".audit-data-row:hover { background-color: #fce7f3 !important; }",
    ".pink-scroll::-webkit-scrollbar { width: 11px; height: 11px; }",
    ".pink-scroll::-webkit-scrollbar-track { background: #fdf2f8; }",
    ".pink-scroll::-webkit-scrollbar-thumb { background: #ec4899; border-radius: 10px; border: 2px solid #fdf2f8; }"
  ].join("\n");
  document.head.appendChild(styleEl);

  // FULL-SCREEN HOVER IMAGE OVERLAY
  var zoomBox = document.createElement("div");
  zoomBox.id = "zepto-hover-zoom-box";
  zoomBox.style.cssText =
    "position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; display: none; " +
    "z-index: 2147483647; pointer-events: none; " +
    "background: rgba(15, 23, 42, 0.86); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); " +
    "flex-direction: column; align-items: center; justify-content: center; padding: 28px; box-sizing: border-box;";
  zoomBox.innerHTML = [
    '<div style="background: #ffffff; border: 4px solid #ec4899; border-radius: 24px; padding: 20px 28px; box-shadow: 0 30px 90px rgba(0, 0, 0, 0.65); display: flex; flex-direction: column; align-items: center; justify-content: center; max-width: 94vw; max-height: 92vh; box-sizing: border-box;">',
      '<img id="zepto-zoom-img" src="" style="width: auto; height: 76vh; max-width: 88vw; max-height: 76vh; object-fit: contain; border-radius: 16px; background: #ffffff;" />',
      '<div id="zepto-zoom-caption" style="margin-top: 14px; font-size: 22px; font-weight: 900; color: #831843; text-align: center; line-height: 1.35; max-width: 85vw; word-wrap: break-word; background: #fdf2f8; padding: 8px 22px; border-radius: 12px; border: 2px solid #f9a8d4;"></div>',
    '</div>'
  ].join("");
  document.body.appendChild(zoomBox);

  var zoomImgEl = document.getElementById("zepto-zoom-img");
  var zoomCaptionEl = document.getElementById("zepto-zoom-caption");

  var container = document.createElement("div");
  container.id = "zepto-lpn-audit-app";
  container.className = "pink-white-canvas";
  container.style.cssText =
    "position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; color: #1e1b4b; " +
    "z-index: 2147483646; display: flex; flex-direction: column; " +
    "font-family: -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif; font-size: 16px; overflow: hidden;";

  var urlParams = new URLSearchParams(window.location.search);
  var defaultTote = urlParams.get("toteId") || "PL-LKO051M-00AQ858";

  var authBadgeBg = initialAuth.token ? "#ecfdf5" : "#fef2f2";
  var authBadgeColor = initialAuth.token ? "#047857" : "#dc2626";
  var authBadgeBorder = initialAuth.token ? "#6ee7b7" : "#fca5a5";
  var authBadgeText = initialAuth.token ? "● Dynamic Auth Active" : "⚠ Auth Not Found";

  container.innerHTML = [
    '<header class="glass-panel" style="margin: 14px 22px 0; border-radius: 18px; padding: 16px 26px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 14px;">',
      '<div style="display: flex; align-items: center; gap: 16px; flex-wrap: wrap;">',
        '<div style="background: linear-gradient(135deg, #ec4899, #db2777); color: #fff; width: 48px; height: 48px; border-radius: 14px; display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: 900;">✨</div>',
        '<div>',
          '<div style="font-size: 22px; font-weight: 900; color: #831843; letter-spacing: 0.3px;">ZEPTO LPN AUDIT SUITE</div>',
          '<div id="header-subtitle" style="font-size: 14px; font-weight: 700; color: #9d174d;">Picking Side • Strict OrderCode Match</div>',
        '</div>',
        '<div style="display: flex; gap: 10px; background: #fff1f5; padding: 6px; border-radius: 14px; border: 2px solid #fbcfe8; margin-left: 10px;">',
          '<button id="tab-picking-side" class="mode-tab-btn mode-tab-active">📦 Picking Side</button>',
          '<button id="tab-sorting-side" class="mode-tab-btn mode-tab-inactive">🔄 Sorting Side</button>',
        '</div>',
        '<span id="audit-status-badge" style="background: #fce7f3; color: #be185d; border: 2px solid #f472b6; padding: 7px 18px; border-radius: 999px; font-weight: 800; font-size: 14px;">Status: Ready</span>',
      '</div>',
      '<div style="display: flex; align-items: center; gap: 12px;">',
        '<span id="audit-auth-pill" style="background: ' + authBadgeBg + '; color: ' + authBadgeColor + '; border: 2px solid ' + authBadgeBorder + '; padding: 8px 16px; border-radius: 999px; font-weight: 800; font-size: 13.5px;">' + authBadgeText + '</span>',
        '<button id="btn-close-audit" style="background: #ffe4e6; color: #be123c; border: 2px solid #fb7185; padding: 10px 22px; border-radius: 12px; cursor: pointer; font-weight: 900; font-size: 15px;">✕ CLOSE</button>',
      '</div>',
    '</header>',

    '<div style="margin: 14px 22px 0; display: flex; gap: 16px; align-items: stretch; flex-wrap: wrap;">',
      '<div class="glass-panel" style="border-radius: 18px; padding: 16px 24px; display: flex; gap: 16px; align-items: flex-end; flex-wrap: wrap; flex: 1;">',
        '<div>',
          '<label id="label-lpn-input" style="display: block; color: #831843; font-size: 14px; margin-bottom: 6px; font-weight: 900;">Enter Dispatch LPN / Tote ID</label>',
          '<input id="input-lpn-id" class="pink-input" type="text" value="' + defaultTote + '" placeholder="e.g. PL-LKO051M-00AQ858" style="padding: 11px 16px; border-radius: 12px; width: 285px; font-size: 16px; font-family: monospace;" />',
        '</div>',
        '<button id="btn-fetch-audit" style="background: linear-gradient(135deg, #ec4899, #be185d); color: #fff; border: none; padding: 12px 26px; border-radius: 12px; cursor: pointer; font-weight: 900; font-size: 15.5px; height: 48px; box-shadow: 0 4px 14px rgba(219, 39, 119, 0.28);">▶ FETCH PICKING AUDIT</button>',
        '<div style="margin-left: auto; display: flex; gap: 12px; align-items: flex-end;">',
          '<input id="input-table-search" class="pink-input" type="text" placeholder="🔎 Filter table..." style="padding: 11px 16px; border-radius: 12px; width: 240px; font-size: 15px;" />',
          '<button id="btn-export-audit-csv" style="background: linear-gradient(135deg, #10b981, #059669); color: #fff; border: none; padding: 12px 22px; border-radius: 12px; cursor: pointer; font-weight: 900; font-size: 15px; height: 48px; box-shadow: 0 4px 14px rgba(16, 185, 129, 0.25);">📥 Export CSV</button>',
        '</div>',
      '</div>',

      '<div style="display: flex; gap: 14px;">',
        '<div class="glass-panel" style="border-radius: 18px; padding: 14px 24px; min-width: 135px; display: flex; flex-direction: column; justify-content: center; align-items: center;">',
          '<span style="font-size: 12.5px; font-weight: 900; color: #9d174d; text-transform: uppercase;">Total SKUs</span>',
          '<span id="kpi-total-skus" style="font-size: 32px; font-weight: 900; color: #db2777; line-height: 1.2;">0</span>',
        '</div>',
        '<div class="glass-panel" style="border-radius: 18px; padding: 14px 24px; min-width: 135px; display: flex; flex-direction: column; justify-content: center; align-items: center;">',
          '<span style="font-size: 12.5px; font-weight: 900; color: #9d174d; text-transform: uppercase;">Total Qty</span>',
          '<span id="kpi-total-qty" style="font-size: 32px; font-weight: 900; color: #be185d; line-height: 1.2;">0</span>',
        '</div>',
        '<div class="glass-panel" style="border-radius: 18px; padding: 14px 24px; min-width: 240px; display: flex; flex-direction: column; justify-content: center;">',
          '<span id="kpi-ref-label" style="font-size: 12.5px; font-weight: 900; color: #9d174d; text-transform: uppercase;">Matched Order</span>',
          '<span id="kpi-order-code" style="font-size: 17px; font-weight: 900; color: #1e1b4b; font-family: monospace; margin-top: 3px;">-</span>',
          '<span id="kpi-updated-at" style="font-size: 13px; font-weight: 700; color: #64748b; margin-top: 3px;">Updated: -</span>',
        '</div>',
      '</div>',
    '</div>',

    '<div style="margin: 12px 22px 0; height: 7px; background: rgba(244, 114, 182, 0.22); border-radius: 999px; overflow: hidden;">',
      '<div id="audit-progress-bar" style="height: 100%; width: 0%; background: linear-gradient(90deg, #ec4899, #8b5cf6); transition: width 0.25s;"></div>',
    '</div>',

    '<main class="glass-panel" style="flex: 1; margin: 12px 22px 20px; border-radius: 20px; display: flex; flex-direction: column; overflow: hidden; padding: 10px;">',
      '<div class="pink-scroll" style="flex: 1; overflow: auto; border-radius: 12px;">',
        '<table class="audit-bordered-table">',
          '<thead id="audit-table-head">',
            '<tr style="background: linear-gradient(90deg, #fbcfe8, #fce7f3); position: sticky; top: 0; z-index: 10;">',
              '<th style="color: #831843; text-align: center; width: 55px;">#</th>',
              '<th style="color: #831843; text-align: center; width: 110px;">Image (Full Zoom)</th>',
              '<th style="color: #be185d;">LPN No</th>',
              '<th style="color: #9d174d;">Order Code</th>',
              '<th style="color: #6b21a8;">SKU ID</th>',
              '<th style="color: #1e1b4b; min-width: 260px;">SKU Name</th>',
              '<th style="text-align: center; color: #047857; font-size: 17px; width: 80px;">Qty</th>',
              '<th style="color: #db2777; font-size: 16.5px;">👤 Packer Name & Mobile</th>',
              '<th style="color: #334155;">Bin / Picked Time</th>',
            '</tr>',
          '</thead>',
          '<tbody id="audit-table-body">',
            '<tr><td colspan="9" style="text-align: center; padding: 80px 20px; color: #9d174d; font-size: 18px; font-weight: 800;">LPN / Tote ID enter karein aur Fetch button dabayein.</td></tr>',
          '</tbody>',
        '</table>',
      '</div>',
    '</main>'
  ].join("");

  document.body.appendChild(container);
  document.getElementById("btn-close-audit").onclick = function () {
    zoomBox.remove();
    container.remove();
    styleEl.remove();
  };

  container.addEventListener("mouseover", function (e) {
    var img = e.target.closest(".sku-thumb-img");
    if (img && img.src) {
      zoomImgEl.src = img.src;
      zoomCaptionEl.textContent = img.getAttribute("data-title") || "";
      zoomBox.style.display = "flex";
    }
  });

  container.addEventListener("mouseout", function (e) {
    if (e.target.closest(".sku-thumb-img")) {
      zoomBox.style.display = "none";
    }
  });

  var currentMode = "PICKING";
  var exportedRows = [];
  var sleep = function (ms) {
    return new Promise(function (r) {
      setTimeout(r, ms);
    });
  };

  var tabPicking = document.getElementById("tab-picking-side");
  var tabSorting = document.getElementById("tab-sorting-side");
  var headerSubtitle = document.getElementById("header-subtitle");
  var labelLpnInput = document.getElementById("label-lpn-input");
  var inputLpnId = document.getElementById("input-lpn-id");
  var btnFetchAudit = document.getElementById("btn-fetch-audit");
  var kpiRefLabel = document.getElementById("kpi-ref-label");
  var thead = document.getElementById("audit-table-head");
  var tbody = document.getElementById("audit-table-body");

  function setMode(mode) {
    currentMode = mode;
    exportedRows = [];
    zoomBox.style.display = "none";
    document.getElementById("kpi-total-skus").textContent = "0";
    document.getElementById("kpi-total-qty").textContent = "0";
    document.getElementById("kpi-order-code").textContent = "-";
    document.getElementById("kpi-updated-at").textContent = "Updated: -";
    document.getElementById("audit-progress-bar").style.width = "0%";
    document.getElementById("audit-status-badge").textContent = "Status: Ready";

    if (mode === "PICKING") {
      tabPicking.className = "mode-tab-btn mode-tab-active";
      tabSorting.className = "mode-tab-btn mode-tab-inactive";
      headerSubtitle.textContent = "Picking Side • Strict OrderCode Match";
      labelLpnInput.textContent = "Enter Dispatch LPN / Tote ID";
      inputLpnId.placeholder = "e.g. PL-LKO051M-00AQ858";
      if (inputLpnId.value === "B1-BLKO05900C279-184") inputLpnId.value = "PL-LKO051M-00AQ858";
      btnFetchAudit.textContent = "▶ FETCH PICKING AUDIT";
      kpiRefLabel.textContent = "Matched Order";

      thead.innerHTML = [
        '<tr style="background: linear-gradient(90deg, #fbcfe8, #fce7f3); position: sticky; top: 0; z-index: 10;">',
          '<th style="color: #831843; text-align: center; width: 55px;">#</th>',
          '<th style="color: #831843; text-align: center; width: 110px;">Image (Full Zoom)</th>',
          '<th style="color: #be185d;">LPN No</th>',
          '<th style="color: #9d174d;">Order Code</th>',
          '<th style="color: #6b21a8;">SKU ID</th>',
          '<th style="color: #1e1b4b; min-width: 260px;">SKU Name</th>',
          '<th style="text-align: center; color: #047857; font-size: 17px; width: 80px;">Qty</th>',
          '<th style="color: #db2777; font-size: 16.5px;">👤 Packer Name & Mobile</th>',
          '<th style="color: #334155;">Bin / Picked Time</th>',
        '</tr>'
      ].join("");
      tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 80px 20px; color: #9d174d; font-size: 18px; font-weight: 800;">Dispatch LPN ID enter karein aur <b>"FETCH PICKING AUDIT"</b> dabayein.</td></tr>';
    } else {
      tabSorting.className = "mode-tab-btn mode-tab-active";
      tabPicking.className = "mode-tab-btn mode-tab-inactive";
      headerSubtitle.textContent = "Sorting Side • Sort LPN & Sorter/Packer Lookup";
      labelLpnInput.textContent = "Enter Sorting Tote / LPN ID";
      inputLpnId.placeholder = "e.g. B1-BLKO05900C279-184";
      if (inputLpnId.value === "PL-LKO051M-00AQ858") inputLpnId.value = "B1-BLKO05900C279-184";
      btnFetchAudit.textContent = "▶ FETCH SORTING AUDIT";
      kpiRefLabel.textContent = "Sortlist / Batch";

      thead.innerHTML = [
        '<tr style="background: linear-gradient(90deg, #fbcfe8, #fce7f3); position: sticky; top: 0; z-index: 10;">',
          '<th style="color: #831843; text-align: center; width: 55px;">#</th>',
          '<th style="color: #be185d;">Sort Tote ID</th>',
          '<th style="color: #9d174d;">Picklist Code</th>',
          '<th style="color: #6b21a8;">Sortlist Code</th>',
          '<th style="text-align: center; color: #047857;">SKUs</th>',
          '<th style="text-align: center; color: #047857; font-size: 17px;">Qty</th>',
          '<th style="color: #db2777; font-size: 16.5px;">👤 Packer Name & Mobile</th>',
          '<th style="color: #7e22ce; font-size: 16.5px;">🔄 Sorter Name & Mobile</th>',
          '<th style="color: #334155;">Status / Updated At</th>',
        '</tr>'
      ].join("");
      tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 80px 20px; color: #9d174d; font-size: 18px; font-weight: 800;">Sorting Tote ID enter karein aur <b>"FETCH SORTING AUDIT"</b> dabayein.</td></tr>';
    }
  }

  tabPicking.onclick = function () { setMode("PICKING"); };
  tabSorting.onclick = function () { setMode("SORTING"); };

  function resolveImageUrl(rawPath) {
    if (!rawPath) return "";
    if (rawPath.indexOf("http") === 0) return rawPath;
    var clean = rawPath;
    while (clean.indexOf("/") === 0) clean = clean.slice(1);
    return "https://cdn.zeptonow.com/production/" + clean;
  }

  document.getElementById("input-table-search").oninput = function (e) {
    var q = e.target.value.toLowerCase().trim();
    document.querySelectorAll(".audit-data-row").forEach(function (tr) {
      tr.style.display = tr.textContent.toLowerCase().indexOf(q) !== -1 ? "" : "none";
    });
  };

  document.getElementById("btn-export-audit-csv").onclick = function () {
    if (!exportedRows.length) return alert("Pehle data fetch karein!");

    var headers = [];
    var csvLines = [];

    if (currentMode === "PICKING") {
      headers = ["LPN No", "Order Code", "Order ID", "SKU ID", "SKU Name", "Qty", "Packer Name", "Mobile No", "Raw Email", "From Bin", "Picked Time", "Image URL"];
      csvLines.push(headers.join(","));
      exportedRows.forEach(function (r) {
        var safeName = String(r.skuName || "").split('"').join('""');
        csvLines.push([
          '"' + r.lpnNo + '"',
          '"' + r.orderCode + '"',
          '"' + r.orderId + '"',
          '"' + r.skuId + '"',
          '"' + safeName + '"',
          r.qty,
          '"' + r.packerName + '"',
          '"' + r.mobileNo + '"',
          '"' + r.rawEmail + '"',
          '"' + r.fromBin + '"',
          '"' + r.pickedAt + '"',
          '"' + r.imageUrl + '"'
        ].join(","));
      });
    } else {
      headers = ["Sort Tote ID", "Batch Code", "Picklist Code", "Sortlist Code", "SKU Count", "Quantity", "Packer Name", "Packer Mobile", "Sorter Name", "Sorter Mobile", "Picklist Status", "Sortlist Status", "Updated At"];
      csvLines.push(headers.join(","));
      exportedRows.forEach(function (r) {
        csvLines.push([
          '"' + r.toteId + '"',
          '"' + r.batchCode + '"',
          '"' + r.picklist + '"',
          '"' + r.sortlist + '"',
          r.skuCount,
          r.quantity,
          '"' + r.packerName + '"',
          '"' + r.packerMobile + '"',
          '"' + r.sorterName + '"',
          '"' + r.sorterMobile + '"',
          '"' + r.picklistStatus + '"',
          '"' + r.sortlistStatus + '"',
          '"' + r.updatedAt + '"'
        ].join(","));
      });
    }

    var blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "zepto_" + currentMode.toLowerCase() + "_audit_" + Date.now() + ".csv";
    a.click();
  };

  async function fetchStaffMaps(headers) {
    var mobileToStaff = new Map();
    var idToStaff = new Map();
    var nameToStaff = new Map();
    var userToStaff = new Map();

    var urls = [
      "https://thor.zepto.co.in/api/v1/staff/mh-packer-list?useCase=INBOUND",
      "https://thor.zepto.co.in/api/v1/staff/mh-packer-list?useCase=OUTBOUND",
      "https://thor.zepto.co.in/api/v1/staff/mh-packer-list"
    ];

    for (var u = 0; u < urls.length; u++) {
      try {
        var res = await fetch(urls[u], { headers: headers, method: "GET", mode: "cors", credentials: "include" });
        if (res.ok) {
          var json = await res.json();
          var list = extractRecordsArray(json);
          list.forEach(function (p) {
            var rawMob = p.mobileNo || p.mobile || p.phone || p.contactNumber || "";
            var userStr = String(p.userName || p.email || p.userEmail || "").trim();
            // Extract valid Indian mobile (starts with 6, 7, 8, or 9) with fallback from userName/email
            var mob = extractIndianMobile(rawMob, true) || extractIndianMobile(userStr, true);
            var name = String(p.packerName || p.name || "").trim();
            var id = String(p.packerId || p.id || p.userId || "").trim();
            var info = {
              packerName: name || "Unknown",
              mobileNo: mob || "-",
              userName: userStr
            };
            if (mob && !mobileToStaff.has(mob)) mobileToStaff.set(mob, info);
            if (id && !idToStaff.has(id)) idToStaff.set(id, info);
            if (name && !nameToStaff.has(name.toLowerCase())) nameToStaff.set(name.toLowerCase(), info);
            if (userStr) {
              var lowUser = userStr.toLowerCase();
              if (!userToStaff.has(lowUser)) userToStaff.set(lowUser, info);
              if (lowUser.indexOf("@") !== -1) {
                var uPrefix = lowUser.split("@")[0];
                if (uPrefix && !userToStaff.has(uPrefix)) userToStaff.set(uPrefix, info);
              }
            }
          });
        }
      } catch (e) {}
    }
    return {
      mobileToStaff: mobileToStaff,
      idToStaff: idToStaff,
      nameToStaff: nameToStaff,
      userToStaff: userToStaff
    };
  }

  // MULTI-STEP FALLBACK RESOLVER FOR PICKER NAME & INDIAN MOBILE (6,7,8,9)
  function resolvePickerWithIndianMobileFallback(matchedMov, staffMaps) {
    var mobileToStaff = staffMaps.mobileToStaff;
    var idToStaff = staffMaps.idToStaff;
    var nameToStaff = staffMaps.nameToStaff;
    var userToStaff = staffMaps.userToStaff;

    var rawEmail = String(
      matchedMov.email ||
      matchedMov.userEmail ||
      matchedMov.userName ||
      matchedMov.createdBy ||
      matchedMov.updatedBy ||
      ""
    ).trim();

    var emailPrefix = rawEmail.indexOf("@") !== -1 ? rawEmail.split("@")[0].trim() : rawEmail;
    var validMobile = "";
    var matchedStaff = null;

    // 1. Primary: Extract valid Indian mobile (6,7,8,9) from email prefix / rawEmail
    validMobile = extractIndianMobile(emailPrefix, true) || extractIndianMobile(rawEmail, true);

    // 2. Fallback 1: Check explicit mobile/user fields in movement record
    if (!validMobile) {
      var candidateFields = [
        matchedMov.mobileNo,
        matchedMov.mobile,
        matchedMov.phone,
        matchedMov.contactNumber,
        matchedMov.pickerMobile,
        matchedMov.packerMobile,
        matchedMov.userName,
        matchedMov.createdBy,
        matchedMov.updatedBy,
        matchedMov.actorName,
        matchedMov.user
      ];
      for (var f = 0; f < candidateFields.length; f++) {
        if (candidateFields[f] && typeof candidateFields[f] !== "object") {
          var foundMob = extractIndianMobile(candidateFields[f], true);
          if (foundMob) {
            validMobile = foundMob;
            break;
          }
        }
      }
    }

    // 3. Fallback 2: Lookup staff directory via email, username prefix, userId, or name to get their [6-9] mobile
    if (validMobile && mobileToStaff.has(validMobile)) {
      matchedStaff = mobileToStaff.get(validMobile);
    }
    if (!matchedStaff && rawEmail) {
      matchedStaff =
        userToStaff.get(rawEmail.toLowerCase()) ||
        (emailPrefix && userToStaff.get(emailPrefix.toLowerCase())) ||
        (emailPrefix && nameToStaff.get(emailPrefix.toLowerCase())) ||
        null;
    }
    if (!matchedStaff) {
      var movUserId = String(matchedMov.userId || matchedMov.pickerId || matchedMov.packerId || matchedMov.actorId || "").trim();
      if (movUserId && idToStaff.has(movUserId)) {
        matchedStaff = idToStaff.get(movUserId);
      }
    }
    if (!matchedStaff) {
      var movUserName = String(matchedMov.pickerName || matchedMov.packerName || matchedMov.userFullName || "").trim();
      if (movUserName && nameToStaff.has(movUserName.toLowerCase())) {
        matchedStaff = nameToStaff.get(movUserName.toLowerCase());
      }
    }

    if (!validMobile && matchedStaff && isValidIndianMobile(matchedStaff.mobileNo)) {
      validMobile = matchedStaff.mobileNo;
    }

    // 4. Fallback 3: Boundary-safe scan across all string values of matchedMov (excludes 13-digit timestamps & non-[6-9] numbers)
    if (!validMobile) {
      var vals = Object.values(matchedMov);
      for (var v = 0; v < vals.length; v++) {
        if (typeof vals[v] === "string" && vals[v].length >= 10 && vals[v].length <= 60) {
          var scanMob = extractIndianMobile(vals[v], false);
          if (scanMob) {
            validMobile = scanMob;
            if (!matchedStaff && mobileToStaff.has(validMobile)) {
              matchedStaff = mobileToStaff.get(validMobile);
            }
            break;
          }
        }
      }
    }

    var resolvedPackerName = "Name Not Found";
    var extractedMobile = validMobile || "-";

    if (matchedStaff && matchedStaff.packerName && matchedStaff.packerName !== "Unknown") {
      resolvedPackerName = matchedStaff.packerName;
    } else if (validMobile) {
      resolvedPackerName = "Mobile: " + validMobile;
    } else if (emailPrefix) {
      resolvedPackerName = emailPrefix;
    } else {
      resolvedPackerName = "Email Blank in Log";
    }

    return {
      rawEmail: rawEmail,
      extractedMobile: extractedMobile,
      resolvedPackerName: resolvedPackerName
    };
  }

  async function findBestPickingMovement(skuId, targetOrderCodeLower, headers) {
    var fallbackMovementWithoutEmail = null;

    for (var page = 0; page < 3; page++) {
      var auditUrl = "https://thor.zepto.co.in/api/v1/audit/inventory-movement?pageNo=" + page + "&pageSize=100&skuId=" + encodeURIComponent(skuId);
      var res = await fetch(auditUrl, { headers: headers, method: "GET", mode: "cors", credentials: "include" });
      if (!res.ok) break;

      var json = await res.json();
      var movements = extractRecordsArray(json);
      if (!movements.length) break;

      var orderMatches = movements.filter(function (m) {
        var mapCode = String((m.remarksMap && m.remarksMap.ORDER_CODE) || "").toLowerCase().trim();
        var remarkStr = String(m.remark || "").toLowerCase();
        return mapCode === targetOrderCodeLower || remarkStr.indexOf(targetOrderCodeLower) !== -1;
      });

      if (orderMatches.length > 0) {
        var exactPickedWithEmail = orderMatches.find(function (m) {
          var email = String(m.email || m.userEmail || m.userName || m.createdBy || "").trim();
          var isPicking = m.flow === "PICKED" || String(m.type || "").indexOf("PICKING") !== -1;
          return email.length > 0 && isPicking;
        });
        if (exactPickedWithEmail) return exactPickedWithEmail;

        var anyMatchWithEmail = orderMatches.find(function (m) {
          var email = String(m.email || m.userEmail || m.userName || m.createdBy || "").trim();
          return email.length > 0;
        });
        if (anyMatchWithEmail) return anyMatchWithEmail;

        if (!fallbackMovementWithoutEmail) {
          fallbackMovementWithoutEmail = orderMatches[0];
        }
      }

      if (json.hasNext === false) break;
    }

    return fallbackMovementWithoutEmail;
  }

  btnFetchAudit.onclick = async function () {
    var lpnId = inputLpnId.value.trim();
    var badge = document.getElementById("audit-status-badge");
    var progressBar = document.getElementById("audit-progress-bar");
    var kpiSkus = document.getElementById("kpi-total-skus");
    var kpiQty = document.getElementById("kpi-total-qty");
    var kpiOrder = document.getElementById("kpi-order-code");
    var kpiUpdated = document.getElementById("kpi-updated-at");

    if (!lpnId) return alert("LPN / Tote ID daalna zaroori hai!");

    exportedRows = [];
    kpiSkus.textContent = "0";
    kpiQty.textContent = "0";
    kpiOrder.textContent = "-";
    kpiUpdated.textContent = "Updated: -";
    progressBar.style.width = "10%";

    try {
      var headers = getHeaders();
      var encodedLpn = encodeURIComponent(lpnId);

      badge.textContent = "Loading Staff Directory (useCase=INBOUND)...";
      var staffMaps = await fetchStaffMaps(headers);
      var idToStaff = staffMaps.idToStaff;
      var nameToStaff = staffMaps.nameToStaff;

      if (currentMode === "SORTING") {
        progressBar.style.width = "45%";
        badge.textContent = "Fetching Sorting LPNs for " + lpnId + "...";
        tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 60px; color: #be185d; font-size: 18px; font-weight: 800;">Fetching Sorting LPN details...</td></tr>';

        var sortUrl = "https://thor.zepto.co.in/api/v1/lpn/outbound-mh/sort-lpns?pageNo=0&pageSize=17&toteId=" + encodedLpn;
        var res = await fetch(sortUrl, { headers: headers, method: "GET", mode: "cors", credentials: "include" });

        if (res.status === 401) throw new Error("401 Unauthorized: Session expire ho gaya hai! Page refresh (F5) karein.");
        if (!res.ok) throw new Error("Sort LPN API Error: " + res.status);

        var data = await res.json();
        var sortRecords = extractRecordsArray(data);

        if (!sortRecords.length) {
          throw new Error('Sorting Tote "' + lpnId + '" ke liye koi record nahi mila.');
        }

        sortRecords.sort(function (a, b) {
          var tA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
          var tB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
          return tB - tA;
        });

        var latest = sortRecords[0];
        var totalSkus = sortRecords.reduce(function (acc, r) { return acc + Number(r.skuCount || 0); }, 0);
        var totalQty = sortRecords.reduce(function (acc, r) { return acc + Number(r.quantity || 0); }, 0);

        kpiSkus.textContent = totalSkus;
        kpiQty.textContent = totalQty;
        kpiOrder.textContent = latest.sortlist || latest.batchCode || "-";
        kpiUpdated.textContent = "Updated: " + (latest.updatedAt ? latest.updatedAt.replace("T", " ").slice(0, 19) : "-");

        tbody.innerHTML = "";

        sortRecords.forEach(function (rec, i) {
          var pName = rec.packerName || "Unassigned";
          var sName = rec.sorterName || "Unassigned";

          var pStaff = idToStaff.get(String(rec.packerId || "").trim()) || nameToStaff.get(pName.toLowerCase());
          var sStaff = idToStaff.get(String(rec.sorterId || "").trim()) || nameToStaff.get(sName.toLowerCase());

          var pMob =
            (pStaff && isValidIndianMobile(pStaff.mobileNo) ? pStaff.mobileNo : "") ||
            extractIndianMobile(rec.packerMobile || rec.packerPhone || pName, true) ||
            "-";
          var sMob =
            (sStaff && isValidIndianMobile(sStaff.mobileNo) ? sStaff.mobileNo : "") ||
            extractIndianMobile(rec.sorterMobile || rec.sorterPhone || sName, true) ||
            "-";
          var updStr = rec.updatedAt ? rec.updatedAt.replace("T", " ").slice(0, 19) : "-";

          exportedRows.push({
            toteId: rec.toteId || lpnId,
            batchCode: rec.batchCode || "-",
            picklist: rec.picklist || "-",
            sortlist: rec.sortlist || "-",
            skuCount: rec.skuCount || 0,
            quantity: rec.quantity || 0,
            packerName: pName,
            packerMobile: pMob,
            sorterName: sName,
            sorterMobile: sMob,
            picklistStatus: rec.picklistStatus || "-",
            sortlistStatus: rec.sortlistStatus || "-",
            updatedAt: updStr
          });

          var rowBg = i % 2 === 0 ? "#ffffff" : "#fff1f5";
          var tr = document.createElement("tr");
          tr.className = "audit-data-row";
          tr.style.background = rowBg;
          tr.innerHTML = [
            '<td style="text-align: center; color: #831843; font-weight: 900; font-size: 16px;">' + (i + 1) + '</td>',
            '<td style="font-weight: 900; color: #be185d; font-family: monospace; font-size: 15.5px; white-space: nowrap;">' + (rec.toteId || lpnId) + '</td>',
            '<td style="font-weight: 800; color: #1e1b4b; font-family: monospace; font-size: 15px; white-space: nowrap;">' + (rec.picklist || "-") + '</td>',
            '<td style="font-weight: 900; color: #6b21a8; font-family: monospace; font-size: 15.5px; white-space: nowrap;">' + (rec.sortlist || "-") + '</td>',
            '<td style="text-align: center; font-weight: 900; font-size: 17px; color: #0f172a;">' + (rec.skuCount || 0) + '</td>',
            '<td style="text-align: center; font-weight: 900; font-size: 20px; color: #059669; background: rgba(16, 185, 129, 0.08);">' + (rec.quantity || 0) + '</td>',
            '<td>',
              '<div style="display: inline-flex; flex-direction: column; background: #fdf2f8; border: 2px solid #ec4899; padding: 7px 14px; border-radius: 12px; gap: 2px;">',
                '<span style="font-weight: 900; font-size: 16px; color: #9d174d;">' + pName + '</span>',
                '<span style="font-weight: 800; font-size: 14.5px; color: #db2777; font-family: monospace;">📞 ' + pMob + '</span>',
              '</div>',
            '</td>',
            '<td>',
              '<div style="display: inline-flex; flex-direction: column; background: #f3e8ff; border: 2px solid #a855f7; padding: 7px 14px; border-radius: 12px; gap: 2px;">',
                '<span style="font-weight: 900; font-size: 16px; color: #6b21a8;">' + sName + '</span>',
                '<span style="font-weight: 800; font-size: 14.5px; color: #7e22ce; font-family: monospace;">📞 ' + sMob + '</span>',
              '</div>',
            '</td>',
            '<td style="font-size: 14px; font-weight: 800; white-space: nowrap;">',
              '<span style="background: #dcfce7; color: #166534; border: 1.5px solid #86efac; padding: 4px 10px; border-radius: 8px; display: inline-block; margin-bottom: 4px;">' + (rec.sortlistStatus || rec.status || "-") + '</span><br>',
              '<span style="color: #9d174d; font-size: 13.5px;">' + updStr + '</span>',
            '</td>'
          ].join("");
          tbody.appendChild(tr);
        });

        progressBar.style.width = "100%";
        badge.textContent = "✓ Sorting Audit Completed (" + sortRecords.length + " Records)";
        return;
      }

      progressBar.style.width = "25%";
      badge.textContent = "Step 2/4: Finding Latest Dispatch Record...";
      tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 60px; color: #be185d; font-size: 18px; font-weight: 800;">Fetching Dispatch LPN details...</td></tr>';

      var candidateUrls = [
        "https://thor.zepto.co.in/api/v1/lpn/outbound-mh/dispatch-lpns?pageNo=0&pageSize=25&toteId=" + encodedLpn,
        "https://thor.zepto.co.in/api/v1/lpn/outbound-mh/dispatch-lpns?pageNo=0&pageSize=25&lpnCode=" + encodedLpn,
        "https://thor.zepto.co.in/api/v1/lpn/outbound-mh/dispatch-lpns?pageNo=0&pageSize=25&toteNumber=" + encodedLpn,
        "https://thor.zepto.co.in/api/v1/lpn/outbound-mh/dispatch-lpns?pageNo=0&pageSize=25&search=" + encodedLpn
      ];

      var lpnRecords = [];

      for (var c = 0; c < candidateUrls.length; c++) {
        try {
          var res1 = await fetch(candidateUrls[c], { headers: headers, method: "GET", mode: "cors", credentials: "include" });
          if (res1.status === 401) {
            throw new Error("401 Unauthorized: Session expire ho gaya hai! Page refresh (F5) karein.");
          }
          if (res1.ok) {
            var json1 = await res1.json();
            var list1 = extractRecordsArray(json1);
            if (list1.length > 0) {
              lpnRecords = list1;
              break;
            }
          }
        } catch (err1) {
          if (err1.message.indexOf("401") !== -1) throw err1;
        }
      }

      if (!lpnRecords.length) {
        throw new Error('LPN "' + lpnId + '" ke liye koi dispatch record nahi mila.');
      }

      lpnRecords.sort(function (a, b) {
        var tA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
        var tB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
        return tB - tA;
      });

      var latestRecord = lpnRecords[0];
      var orderId = String(
        latestRecord.orderId ||
        latestRecord.transferOrderId ||
        (latestRecord.order && latestRecord.order.id) ||
        latestRecord.id ||
        ""
      ).trim();
      var orderCode = extractOrderCodeFromRecord(latestRecord);
      var updatedAtStr = latestRecord.updatedAt ? latestRecord.updatedAt.replace("T", " ").slice(0, 19) : "-";

      if (!orderId || !orderCode) {
        throw new Error("Latest dispatch record mein orderId ya orderCode nahi mila.");
      }

      kpiOrder.textContent = orderCode;
      kpiUpdated.textContent = "Updated: " + updatedAtStr;

      progressBar.style.width = "45%";
      badge.textContent = "Step 3/4: Fetching SKUs for " + orderCode + "...";

      var skuUrl = "https://thor.zepto.co.in/api/v1/lpn/" + encodedLpn + "/sku-details?pageNo=0&pageSize=100&orderId=" + encodeURIComponent(orderId);
      var res2 = await fetch(skuUrl, { headers: headers, method: "GET", mode: "cors", credentials: "include" });

      if (!res2.ok) throw new Error("LPN SKU Details API Error: " + res2.status);

      var data2 = await res2.json();
      var skuItems = extractRecordsArray(data2);

      if (!skuItems.length) {
        tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 60px; color: #be185d; font-size: 18px;">Order <b>' + orderCode + '</b> mein koi SKU nahi mila.</td></tr>';
        badge.textContent = "0 SKUs Found";
        return;
      }

      var totalSkusCount = skuItems.length;
      var totalQuantitySum = skuItems.reduce(function (sum, item) { return sum + Number(item.quantity || item.qty || 0); }, 0);
      kpiSkus.textContent = totalSkusCount;
      kpiQty.textContent = totalQuantitySum;

      tbody.innerHTML = "";
      var targetOrderCodeLower = orderCode.toLowerCase();

      for (var i = 0; i < skuItems.length; i++) {
        var item = skuItems[i];
        var skuId = item.skuId || item.id || "-";
        var skuName = item.skuName || item.name || "-";
        var qty = Number(item.quantity || item.qty || 0);
        var imgFull = resolveImageUrl(item.imageUrl || item.skuImage);

        var pct = 45 + Math.round(((i + 1) / skuItems.length) * 55);
        progressBar.style.width = pct + "%";
        badge.textContent = "Step 4/4: Identifying Picker (" + (i + 1) + "/" + skuItems.length + " SKUs)...";

        var rawEmail = "";
        var extractedMobile = "-";
        var resolvedPackerName = "Name Not Found";
        var fromBin = "-";
        var pickedAt = "-";
        var isMatched = false;

        if (skuId !== "-") {
          try {
            var matchedMov = await findBestPickingMovement(skuId, targetOrderCodeLower, headers);

            if (matchedMov) {
              isMatched = true;
              fromBin = matchedMov.fromBin || "-";
              pickedAt = matchedMov.createdAt || "-";

              var resolved = resolvePickerWithIndianMobileFallback(matchedMov, staffMaps);
              rawEmail = resolved.rawEmail;
              extractedMobile = resolved.extractedMobile;
              resolvedPackerName = resolved.resolvedPackerName;
            }
          } catch (err3) {}
        }

        exportedRows.push({
          lpnNo: lpnId,
          orderCode: orderCode,
          orderId: orderId,
          skuId: skuId,
          skuName: skuName,
          qty: qty,
          packerName: resolvedPackerName,
          mobileNo: extractedMobile,
          rawEmail: rawEmail || "N/A",
          fromBin: fromBin,
          pickedAt: pickedAt,
          imageUrl: imgFull
        });

        var safeTitle = String(skuName || "").split('"').join('""');
        var rowBg = i % 2 === 0 ? "#ffffff" : "#fff1f5";

        var imgHtml = imgFull
          ? '<img src="' + imgFull + '" data-title="' + safeTitle + '" class="sku-thumb-img" />'
          : '<span style="color:#94a3b8; font-weight:700;">No Img</span>';

        var packerHtml = isMatched
          ? '<div style="display: inline-flex; flex-direction: column; background: #fdf2f8; border: 2px solid #ec4899; padding: 7px 14px; border-radius: 12px; gap: 2px;">' +
              '<span style="font-weight: 900; font-size: 16.5px; color: #9d174d;">' + resolvedPackerName + '</span>' +
              '<span style="font-weight: 800; font-size: 15px; color: #db2777; font-family: monospace;">📞 ' + extractedMobile + '</span>' +
            '</div>'
          : '<span style="color: #94a3b8; font-weight: 800; font-size: 15px;">Not Matched</span>';

        var tr = document.createElement("tr");
        tr.className = "audit-data-row";
        tr.style.background = rowBg;
        tr.innerHTML = [
          '<td style="text-align: center; color: #831843; font-weight: 900; font-size: 16px;">' + (i + 1) + '</td>',
          '<td style="text-align: center; padding: 10px;">' + imgHtml + '</td>',
          '<td style="font-weight: 900; color: #be185d; font-family: monospace; font-size: 15.5px; white-space: nowrap;">' + lpnId + '</td>',
          '<td style="font-weight: 900; color: #831843; font-family: monospace; font-size: 15.5px; white-space: nowrap;" title="UUID: ' + orderId + '">' + orderCode + '</td>',
          '<td style="font-family: monospace; font-size: 14.5px; color: #6b21a8; font-weight: 800; white-space: nowrap;">' + skuId + '</td>',
          '<td style="font-weight: 800; color: #1e1b4b; font-size: 16px; min-width: 260px; max-width: 380px; white-space: normal; line-height: 1.4;" title="' + safeTitle + '">' + skuName + '</td>',
          '<td style="text-align: center; font-weight: 900; font-size: 20px; color: #059669; background: rgba(16, 185, 129, 0.08);">' + qty + '</td>',
          '<td style="white-space: nowrap;">' + packerHtml + '</td>',
          '<td style="color: #334155; font-size: 14.5px; font-weight: 700; white-space: nowrap;">',
            '<span style="color: #1e1b4b; font-weight: 900; font-size: 15.5px;">' + fromBin + '</span><br>',
            '<span style="color: #9d174d; font-size: 13.5px; font-weight: 700;">' + pickedAt + '</span>',
          '</td>'
        ].join("");
        tbody.appendChild(tr);

        await sleep(40);
      }

      badge.textContent = "✓ Completed: " + totalSkusCount + " SKUs | " + totalQuantitySum + " Qty Audited";
    } catch (err) {
      console.error(err);
      badge.textContent = "Error: " + err.message;
      tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 60px; color: #dc2626; font-size: 18px; font-weight: 800;">' + err.message + '</td></tr>';
    }
  };
})();
