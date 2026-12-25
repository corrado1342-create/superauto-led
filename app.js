"use strict";

(() => {

    /* Перевірка підключення основних файлів */

    if (!window.CONFIG || typeof window.CONFIG !== "object") {

        console.error(
            "[Супер-АвтоLED] Не завантажено config.js"
        );

        const counter = document.getElementById("counter");

        if (counter) {

            counter.textContent =
                "Помилка завантаження налаштувань.";

        }

        return;

    }

    const config = window.CONFIG;

    /* Посилання OLX */

    document.querySelectorAll("[data-olx]").forEach(link => {

        link.href = config.olx;

    });

    /* Посилання Viber */

    document.querySelectorAll("[data-viber]").forEach(link => {

        link.href = config.viber;

        link.textContent = `Viber · ${config.viberPhone}`;

        link.setAttribute(
            "aria-label",
            `Написати у Viber ${config.viberPhone}`
        );

    });

    /* Перевірка бази автомобілів */

    if (!Array.isArray(window.DATABASE)) {

        console.error(
            "[Супер-АвтоLED] Не завантажено data/database.js"
        );

        const counter = document.getElementById("counter");

        if (counter) {

            counter.textContent =
                "Помилка завантаження бази автомобілів.";

        }

        return;

    }

    /* Елементи сторінки */

    const $ = id => document.getElementById(id);

    const search = $("search");
    const brand = $("brand");
    const model = $("model");
    const year = $("year");

    const cards = $("cards");
    const counter = $("counter");
    const quick = $("quickBrands");

    const more = $("more");
    const empty = $("empty");
    const reset = $("reset");
    const topButton = $("top");
    const toast = $("toast");

    const lamps = window.LAMPS || {};

    const searchAliases = window.SEARCH_ALIASES || {};

    const pageSize = Number(config.pageSize) > 0
        ? Number(config.pageSize)
        : 18;

    let limit = pageSize;

    let filtered = [];

    let toastTimer;

    let searchTimer;

    /* Нормалізація пошуку */

    function normalize(value) {

        return String(value ?? "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[’'`]/g, "")
            .replace(/[-_]/g, " ")
            .replace(/\s+/g, " ")
            .trim();

    }

    /* Нормалізація цоколів */

    function normalizeSocket(value) {

        return String(value ?? "")
            .toLowerCase()
            .trim()
            .replace(/н/g, "h")
            .replace(/в/g, "b")
            .replace(/д/g, "d")
            .replace(/с/g, "s")
            .replace(/і/g, "i")
            .replace(/[\s_-]+/g, "");

    }

    /* Словник цоколів та альтернативних назв */

    const socketMap = new Map();

    for (const [socket, aliases] of Object.entries(lamps)) {

        const canonical = normalizeSocket(socket);

        socketMap.set(canonical, canonical);

        if (Array.isArray(aliases)) {

            for (const alias of aliases) {

                socketMap.set(
                    normalizeSocket(alias),
                    canonical
                );

            }

        }

    }

    /* Додаткові цоколі та поширені позначення */

    const additionalSockets = {

        H1: ["h1"],

        H3: ["h3"],

        H4: ["h4", "9003", "hb2"],

        H7: ["h7"],

        H8: ["h8"],

        H9: ["h9"],

        H11: ["h11"],

        H13: ["h13", "9008"],

        H15: ["h15"],

        H16: ["h16"],

        H27W1: ["h27w1", "880"],

        H27W2: ["h27w2", "881"],

        HIR1: ["hir1", "9011"],

        HIR2: ["hir2", "9012"],

        HB1: ["hb1", "9004"],

        HB3: ["hb3", "9005"],

        HB4: ["hb4", "9006"],

        HB5: ["hb5", "9007"],

        D1S: ["d1s"],

        D1R: ["d1r"],

        D2S: ["d2s"],

        D2R: ["d2r"],

        D3S: ["d3s"],

        D3R: ["d3r"],

        D4S: ["d4s"],

        D4R: ["d4r"],

        D5S: ["d5s"],

        D8S: ["d8s"]

    };

    for (const [socket, aliases] of Object.entries(additionalSockets)) {

        const key = normalizeSocket(socket);

        const canonical = socketMap.get(key) || key;

        for (const alias of aliases) {

            const normalized = normalizeSocket(alias);

            if (!socketMap.has(normalized)) {

                socketMap.set(normalized, canonical);

            }

        }

    }

    /* Отримання єдиного позначення цоколя */

    function getSocket(value) {

        const normalized = normalizeSocket(value);

        return socketMap.get(normalized) || normalized;

    }

    /* Перевірка пошукового слова */

    function isSocket(value) {

        const normalized = normalizeSocket(value);

        return socketMap.has(normalized) ||

            /^h\d{1,2}[a-z]?$/.test(normalized) ||

            /^hb\d{1,2}$/.test(normalized) ||

            /^hir\d+$/.test(normalized) ||

            /^d\d+[sr]$/.test(normalized) ||

            /^h27w[12]$/.test(normalized) ||

            /^psx\d+w$/.test(normalized) ||

            /^w\d+w$/.test(normalized) ||

            /^p\d+w$/.test(normalized) ||

            /^t\d{1,2}$/.test(normalized);

    }

    /* Розбір цоколів із запису автомобіля */

    function extractSockets(value) {

        if (!value) {

            return [];

        }

        const text = String(value).trim();

        if (socketMap.has(normalizeSocket(text))) {

            return [getSocket(text)];

        }

        return text
            .split(/[\s/,;|+]+/)
            .filter(Boolean)
            .map(getSocket);

    }

    /* Підготовка автомобілів */

    const cars = window.DATABASE.map(row => {

        const [
            brand,
            model,
            from,
            to,
            low,
            high,
            fog,
            parking = "",
            drl = ""
        ] = row;

        const name = normalize(`${brand} ${model}`);

        const aliases = [];

        for (const [key, value] of Object.entries(searchAliases)) {

            if (name.includes(normalize(key))) {

                if (Array.isArray(value)) {

                    aliases.push(...value);

                } else {

                    aliases.push(value);

                }

            }

        }

        const sockets = new Set(

            [
                low,
                high,
                fog,
                parking,
                drl
            ].flatMap(extractSockets)

        );

        const index = normalize([

            name,

            name.replace(/\s/g, ""),

            ...aliases

        ].join(" "));

        return {

            brand,
            model,
            from,
            to,
            low,
            high,
            fog,
            parking,
            drl,
            index,
            sockets

        };

    });

    /* Поточний рік у підвалі */

    $("copyright").textContent = new Date().getFullYear();

    /* Список марок */

    const brands = [...new Set(

        cars.map(car => car.brand)

    )].sort((a, b) => a.localeCompare(b));

    for (const item of brands) {

        brand.add(new Option(item, item));

    }

    /* Список років */

    for (let i = config.yearTo; i >= config.yearFrom; i--) {

        year.add(new Option(i, i));

    }

    /* Список моделей */

    function updateModels() {

        model.replaceChildren(

            new Option("Усі моделі", "")

        );

        const models = [...new Set(

            cars
                .filter(car =>
                    !brand.value || car.brand === brand.value
                )
                .map(car => car.model)

        )].sort((a, b) =>

            a.localeCompare(b, "uk", { numeric: true })

        );

        for (const item of models) {

            model.add(new Option(item, item));

        }

        model.value = "";

    }

    /* Швидкі кнопки марок */

    function createQuickBrands() {

        const list = [

            "",

            ...(config.quickBrands || []).filter(item =>
                brands.includes(item)
            )

        ];

        for (const item of list) {

            const button = document.createElement("button");

            button.type = "button";

            button.textContent = item || "Усі марки";

            button.dataset.brand = item;

            button.addEventListener("click", () => {

                clearTimeout(searchTimer);

                search.value = "";

                brand.value = item;

                model.value = "";

                year.value = "";

                updateModels();

                applyFilters();

            });

            quick.appendChild(button);

        }

    }

    /* Повідомлення */

    function showToast(message) {

        clearTimeout(toastTimer);

        toast.textContent = message;

        toast.hidden = false;

        toastTimer = setTimeout(() => {

            toast.hidden = true;

        }, 2200);

    }

    /* Текст для копіювання */

    function copyText(car) {

        const isXenon = /xenon/i.test(car.model);

        return [

            `${car.brand} ${car.model}`,

            `Роки: ${car.from}–${car.to}`,

            `Ближнє світло: ${car.low || "Уточнити"}`,

            `Дальнє світло: ${car.high || "Уточнити"}`,

            `ПТФ: ${car.fog || "Уточнити"}`,

            car.parking
                ? `Габарити: ${car.parking}`
                : "",

            car.drl
                ? `ДХО: ${car.drl}`
                : "",

            isXenon
                ? "Підбір для штатної ксенонової оптики, залежить від комплектації."
                : "Підбір для галогенової оптики, залежить від комплектації.",

            `${config.name} — ${config.website}`,

            `Замовити: ${config.olx}`,

            `Viber: ${config.viberPhone}`

        ].filter(Boolean).join("\n");

    }

    /* Копіювання підбору */

    async function copyCar(car) {

        const text = copyText(car);

        try {

            await navigator.clipboard.writeText(text);

            showToast("✓ Підбір скопійовано");

        } catch {

            const area = document.createElement("textarea");

            area.value = text;

            area.style.position = "fixed";

            area.style.left = "-9999px";

            area.style.top = "0";

            area.setAttribute("readonly", "");

            document.body.appendChild(area);

            area.select();

            area.setSelectionRange(0, area.value.length);

            let success = false;

            try {

                success = document.execCommand("copy");

            } catch {

                success = false;

            }

            area.remove();

            if (success) {

                showToast("✓ Підбір скопійовано");

            } else {

                window.prompt("Скопіюйте підбір:", text);

            }

        }

    }

    /* Захист тексту при виведенні */

    function escape(value) {

        return String(value ?? "").replace(/[&<>"']/g, char => ({

            "&": "&amp;",

            "<": "&lt;",

            ">": "&gt;",

            '"': "&quot;",

            "'": "&#39;"

        })[char]);

    }

    /* Один блок лампи */

    function lampBox(title, socket) {

        const value = socket || "Уточнити";

        const size = value.length > 5 ? "long" : "";

        return `

            <div class="lamp-box">

                <span>${escape(title)}</span>

                <strong class="${size}">
                    ${escape(value)}
                </strong>

            </div>

        `;

    }

    /* Створення картки автомобіля */

    function createCard(car) {

        const article = document.createElement("article");

        article.className = "card";

        const extra = [

            car.parking
                ? `Габарити: ${escape(car.parking)}`
                : "",

            car.drl
                ? `ДХО: ${escape(car.drl)}`
                : ""

        ].filter(Boolean).join(" · ");

        article.innerHTML = `

            <div class="card-head">

                <div>

                    <div class="car-brand">

                        ${escape(car.brand)}

                    </div>

                    <h2>${escape(car.model)}</h2>

                </div>

                <span class="years">

                    ${car.from}–${car.to}

                </span>

            </div>

            <div class="lamp-grid">

                ${lampBox("Ближнє", car.low)}

                ${lampBox("Дальнє", car.high)}

                ${lampBox("ПТФ", car.fog)}

            </div>

            ${extra ? `<p class="extra">${extra}</p>` : ""}

            <div class="card-actions">

                <button type="button"
                        class="btn secondary copy">

                    Копіювати

                </button>

                <a class="btn primary order"
                   target="_blank"
                   rel="noopener noreferrer">

                    На OLX ↗

                </a>

            </div>

        `;

        article.querySelector(".order").href = config.olx;

        article.querySelector(".copy")
            .addEventListener("click", () => copyCar(car));

        return article;

    }

    /* Виведення результатів */

    function render() {

        const fragment = document.createDocumentFragment();

        filtered.slice(0, limit).forEach(car => {

            fragment.appendChild(createCard(car));

        });

        cards.replaceChildren(fragment);

        counter.textContent =
            `Знайдено: ${filtered.length} із ${cars.length}`;

        empty.hidden = filtered.length !== 0;

        more.hidden = limit >= filtered.length;

        const remaining = Math.max(

            0,

            filtered.length - limit

        );

        more.textContent =
            `Показати ще ${Math.min(pageSize, remaining)}`;

        quick.querySelectorAll("button").forEach(button => {

            const active = button.dataset.brand === brand.value;

            button.classList.toggle("active", active);

            button.setAttribute(

                "aria-pressed",

                String(active)

            );

        });

    }

    /* Точний пошук цоколів */

    function matches(car, word) {

        /* Пошук за роком випуску */

        if (/^(19|20)\d{2}$/.test(word)) {

            const selectedYear = Number(word);

            return selectedYear >= car.from &&
                   selectedYear <= car.to;

        }

        /* Пошук за цоколем та альтернативними назвами */

        if (isSocket(word)) {

            return car.sockets.has(

                getSocket(word)

            );

        }

        /* Пошук кількох альтернативних цоколів */

        if (/[/,;|]/.test(word)) {

            const alternatives = word
                .split(/[/,;|]+/)
                .filter(Boolean);

            if (
                alternatives.length &&
                alternatives.every(isSocket)
            ) {

                return alternatives.some(socket =>

                    car.sockets.has(getSocket(socket))

                );

            }

        }

        /* Пошук марки та моделі */

        return car.index.includes(word);

    }

    /* Фільтрація автомобілів */

    function applyFilters() {

        limit = pageSize;

        const query = normalize(search.value)

            /* H 11, H-11, Н 11 → H11 */

            .replace(
                /(^|\s)([hн])\s+(\d{1,2})(?=\s|$|[/,;|])/g,
                "$1$2$3"
            )

            /* HB 3, HIR 2 → HB3, HIR2 */

            .replace(
                /(^|\s)(hb|нв|hir)\s+(\d+)(?=\s|$|[/,;|])/g,
                "$1$2$3"
            )

            /* D 1 S, D3 S → D1S, D3S */

            .replace(
                /(^|\s)([dд])\s*(\d+)\s*([srс])(?=\s|$|[/,;|])/g,
                "$1$2$3$4"
            )

            /* H7 / H11 → H7/H11 */

            .replace(/\s*([/,;|])\s*/g, "$1");

        const words = query
            .split(/\s+/)
            .filter(Boolean);

        const selectedYear = Number(year.value);

        filtered = cars.filter(car => {

            if (brand.value && car.brand !== brand.value) {

                return false;

            }

            if (model.value && car.model !== model.value) {

                return false;

            }

            if (
                selectedYear &&
                (
                    selectedYear < car.from ||
                    selectedYear > car.to
                )
            ) {

                return false;

            }

            return words.every(word => matches(car, word));

        });

        render();

    }

    /* Пошук із невеликою затримкою */

    search.addEventListener("input", () => {

        clearTimeout(searchTimer);

        searchTimer = setTimeout(applyFilters, 150);

    });

    /* Зміна марки */

    brand.addEventListener("change", () => {

        clearTimeout(searchTimer);

        updateModels();

        applyFilters();

    });

    /* Зміна моделі */

    model.addEventListener("change", () => {

        clearTimeout(searchTimer);

        applyFilters();

    });

    /* Зміна року */

    year.addEventListener("change", () => {

        clearTimeout(searchTimer);

        applyFilters();

    });

    /* Показати ще */

    more.addEventListener("click", () => {

        limit += pageSize;

        render();

    });

    /* Повне скидання фільтрів */

    reset.addEventListener("click", () => {

        clearTimeout(searchTimer);

        search.value = "";

        brand.value = "";

        model.value = "";

        year.value = "";

        updateModels();

        applyFilters();

    });

    /* Відображення кнопки повернення нагору */

    window.addEventListener("scroll", () => {

        topButton.hidden = window.scrollY < 500;

    }, { passive: true });

    /* Повернення нагору */

    topButton.addEventListener("click", () => {

        window.scrollTo({

            top: 0,

            behavior: "smooth"

        });

    });

    /* Запуск */

    createQuickBrands();

    updateModels();

    applyFilters();

})();
