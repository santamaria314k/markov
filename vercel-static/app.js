const model = {
    states: ["Positivo", "Neutral", "Negativo"],
    observations: ["excelente", "bueno", "normal", "malo", "terrible"],
    initialProb: {
        Positivo: 0.4,
        Neutral: 0.35,
        Negativo: 0.25,
    },
    transitionProb: {
        Positivo: { Positivo: 0.7, Neutral: 0.2, Negativo: 0.1 },
        Neutral: { Positivo: 0.25, Neutral: 0.5, Negativo: 0.25 },
        Negativo: { Positivo: 0.1, Neutral: 0.25, Negativo: 0.65 },
    },
    emissionProb: {
        Positivo: {
            excelente: 0.45,
            bueno: 0.35,
            normal: 0.12,
            malo: 0.05,
            terrible: 0.03,
        },
        Neutral: {
            excelente: 0.1,
            bueno: 0.2,
            normal: 0.45,
            malo: 0.15,
            terrible: 0.1,
        },
        Negativo: {
            excelente: 0.03,
            bueno: 0.07,
            normal: 0.15,
            malo: 0.35,
            terrible: 0.4,
        },
    },
};

const wordEquivalences = {
    excelente: [
        "excelente",
        "perfecto",
        "perfecta",
        "maravilloso",
        "maravillosa",
        "increible",
        "espectacular",
        "fantastico",
        "fantastica",
        "magnifico",
        "magnifica",
    ],
    bueno: [
        "bien",
        "bueno",
        "buena",
        "feliz",
        "contento",
        "contenta",
        "alegre",
        "positivo",
        "positiva",
        "agradable",
        "mejor",
        "gusta",
        "encanta",
    ],
    normal: [
        "normal",
        "regular",
        "tranquilo",
        "tranquila",
        "estable",
        "ok",
        "neutral",
        "indiferente",
        "comun",
        "igual",
    ],
    malo: [
        "mal",
        "malo",
        "mala",
        "triste",
        "deprimido",
        "deprimida",
        "molesto",
        "molesta",
        "preocupado",
        "preocupada",
        "ansioso",
        "ansiosa",
        "enojado",
        "enojada",
        "rabia",
        "dolor",
        "odio",
        "odiar",
    ],
    terrible: [
        "terrible",
        "horrible",
        "fatal",
        "pesimo",
        "pesima",
        "desesperado",
        "desesperada",
        "matar",
        "matarme",
        "matarlo",
        "matarla",
        "morir",
        "muero",
        "suicidio",
        "suicidarme",
        "destruir",
        "amenaza",
    ],
};

const phraseEquivalences = {
    "me siento mal": "malo",
    "me siento malo": "malo",
    "me siento mala": "malo",
    "me siento fatal": "terrible",
    "me siento horrible": "terrible",
    "estoy mal": "malo",
    "estoy fatal": "terrible",
    "estoy horrible": "terrible",
    "me siento bien": "bueno",
    "estoy bien": "bueno",
    "me siento feliz": "bueno",
    "me siento triste": "malo",
    "quiero matar": "terrible",
    "quiero morirme": "terrible",
    "me quiero morir": "terrible",
};

const conductKeywords = {
    empathy: ["ayudar", "apoyar", "cuidar", "comprender", "respeto", "perdon", "gracias", "colaborar", "solidario", "solidaria"],
    altruism: ["ayudar", "donar", "servir", "proteger", "acompanar", "compartir", "voluntario", "voluntaria", "beneficiar"],
    hostility: ["odio", "odiar", "rabia", "venganza", "golpear", "herir", "amenazar", "amenaza", "matar", "matarme", "matarlo", "matarla", "destruir", "humillar"],
    analytic: ["porque", "analizar", "evidencia", "logica", "datos", "razon", "cuestiono", "duda", "verificar", "argumento"],
    daily: ["trabajo", "estudio", "casa", "familia", "comprar", "hacer", "necesito", "quiero", "siento"],
};

const highRiskExpressions = [
    "quiero matar",
    "voy a matar",
    "quiero herir",
    "voy a herir",
    "hacer dano",
    "hacerle dano",
    "me quiero morir",
    "quiero morirme",
    "suicidarme",
];

const interpreter = Object.entries(wordEquivalences).reduce((result, [category, words]) => {
    words.forEach((word) => {
        result[word] = category;
    });
    return result;
}, {});

function normalizeText(text) {
    return text
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function getWords(text) {
    return normalizeText(text).match(/\b\w+\b/g) || [];
}

function interpretPhrase(phrase) {
    const normalizedPhrase = normalizeText(phrase);
    const words = getWords(phrase);
    const interpreted = [];
    const usedIndexes = new Set();

    Object.entries(phraseEquivalences).forEach(([expression, category]) => {
        const expressionWords = expression.split(" ");
        const expressionLength = expressionWords.length;

        for (let index = 0; index <= words.length - expressionLength; index += 1) {
            const range = Array.from({ length: expressionLength }, (_, offset) => index + offset);
            const alreadyUsed = range.some((position) => usedIndexes.has(position));
            const matches = words.slice(index, index + expressionLength).join(" ") === expression;

            if (!alreadyUsed && matches && normalizedPhrase.includes(expression)) {
                interpreted.push({
                    index,
                    source: words.slice(index, index + expressionLength).join(" "),
                    observation: category,
                });
                range.forEach((position) => usedIndexes.add(position));
            }
        }
    });

    words.forEach((word, index) => {
        if (usedIndexes.has(index)) return;
        const category = interpreter[word];
        if (category) {
            interpreted.push({ index, source: word, observation: category });
        }
    });

    const ignoredWords = words.filter((word, index) => !usedIndexes.has(index) && !interpreter[word]);

    interpreted.sort((a, b) => a.index - b.index);
    return { interpreted, ignoredWords };
}

function emission(state, observation) {
    return model.emissionProb[state][observation] || 0;
}

function viterbi(observedSequence) {
    if (observedSequence.length === 0) {
        return { path: [], probability: 0 };
    }

    let probabilities = {};
    let paths = {};
    const firstObservation = observedSequence[0];

    model.states.forEach((state) => {
        probabilities[state] = model.initialProb[state] * emission(state, firstObservation);
        paths[state] = [state];
    });

    observedSequence.slice(1).forEach((observation) => {
        const newProbabilities = {};
        const newPaths = {};

        model.states.forEach((currentState) => {
            const candidates = model.states.map((previousState) => ({
                previousState,
                probability:
                    probabilities[previousState] *
                    model.transitionProb[previousState][currentState] *
                    emission(currentState, observation),
            }));
            const best = candidates.reduce((winner, candidate) =>
                candidate.probability > winner.probability ? candidate : winner
            );
            newProbabilities[currentState] = best.probability;
            newPaths[currentState] = [...paths[best.previousState], currentState];
        });

        probabilities = newProbabilities;
        paths = newPaths;
    });

    const finalState = model.states.reduce((winner, state) =>
        probabilities[state] > probabilities[winner] ? state : winner
    );

    return {
        path: paths[finalState],
        probability: probabilities[finalState],
    };
}

function stateProbabilities(observedSequence) {
    if (observedSequence.length === 0) {
        return Object.fromEntries(model.states.map((state) => [state, 0]));
    }

    let probabilities = {};
    const firstObservation = observedSequence[0];

    model.states.forEach((state) => {
        probabilities[state] = model.initialProb[state] * emission(state, firstObservation);
    });

    observedSequence.slice(1).forEach((observation) => {
        const newProbabilities = {};
        model.states.forEach((currentState) => {
            const total = model.states.reduce(
                (sum, previousState) =>
                    sum + probabilities[previousState] * model.transitionProb[previousState][currentState],
                0
            );
            newProbabilities[currentState] = total * emission(currentState, observation);
        });
        probabilities = newProbabilities;
    });

    const totalProbability = Object.values(probabilities).reduce((sum, value) => sum + value, 0);
    if (totalProbability === 0) {
        return Object.fromEntries(model.states.map((state) => [state, 0]));
    }

    return Object.fromEntries(
        Object.entries(probabilities).map(([state, probability]) => [state, probability / totalProbability])
    );
}

function clampScore(value) {
    return Math.max(1, Math.min(10, value));
}

function countHits(wordSet, keywords) {
    return keywords.filter((word) => wordSet.has(word)).length;
}

function analyzeConduct(phrase, interpretedWords) {
    const normalizedPhrase = normalizeText(phrase);
    const words = getWords(phrase);
    const wordSet = new Set(words);

    const empathyHits = countHits(wordSet, conductKeywords.empathy);
    const altruismHits = countHits(wordSet, conductKeywords.altruism);
    const hostilityHits = countHits(wordSet, conductKeywords.hostility);
    const analyticHits = countHits(wordSet, conductKeywords.analytic);
    const dailyHits = countHits(wordSet, conductKeywords.daily);
    const negativeSignals = interpretedWords.filter((item) => ["malo", "terrible"].includes(item.observation)).length;
    const positiveSignals = interpretedWords.filter((item) => ["bueno", "excelente"].includes(item.observation)).length;
    const hasHighRiskExpression = highRiskExpressions.some((expression) => normalizedPhrase.includes(expression));

    const empatia = clampScore(5 + empathyHits + positiveSignals - hostilityHits);
    const hostilidad = clampScore(2 + hostilityHits * 2 + negativeSignals + (hasHighRiskExpression ? 3 : 0));
    const altruismo = clampScore(4 + altruismHits + empathyHits - (hasHighRiskExpression ? 2 : 0));

    let perfil;
    let nivelDeRiesgo;
    let descripcion;

    if (hasHighRiskExpression || hostilidad >= 8) {
        perfil = "Perfil Antisocial/Riesgo";
        nivelDeRiesgo = "Alto";
        descripcion = "El texto contiene expresiones asociadas con dano, amenaza o intencion hostil. La clasificacion se basa en senales del mensaje y requiere revision responsable.";
    } else if (hostilidad >= 5 || negativeSignals >= 2) {
        perfil = "Perfil Antisocial/Riesgo";
        nivelDeRiesgo = "Medio";
        descripcion = "El mensaje muestra carga negativa u hostil, aunque no necesariamente un plan concreto. Conviene revisar el contexto antes de concluir.";
    } else if (empatia >= 7 && altruismo >= 6) {
        perfil = "Ciudadano Etico Ejemplar";
        nivelDeRiesgo = "Bajo";
        descripcion = "El texto expresa empatia, cooperacion o deseo de ayudar, con baja hostilidad detectada.";
    } else if (analyticHits >= 2) {
        perfil = "Esceptico/Analitico";
        nivelDeRiesgo = "Bajo";
        descripcion = "El texto usa lenguaje de analisis, duda o verificacion, con intencion principalmente racional.";
    } else if (dailyHits || words.length > 0) {
        perfil = "Ciudadano Promedio";
        nivelDeRiesgo = "Bajo";
        descripcion = "El mensaje parece cotidiano o funcional, sin senales fuertes de amenaza o altruismo elevado.";
    } else {
        perfil = "Sin informacion suficiente";
        nivelDeRiesgo = "Bajo";
        descripcion = "No hay suficiente contenido para inferir senales conductuales relevantes.";
    }

    return {
        perfil,
        descripcion_conductual: descripcion,
        nivel_de_riesgo: nivelDeRiesgo,
        factores: {
            empatia,
            hostilidad,
            altruismo,
        },
    };
}

function formatDecimal(value, digits = 8) {
    return value.toLocaleString("es-CO", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
    });
}

function renderSequence(interpretedWords, predictedStates) {
    const sequence = document.querySelector("#sequence");
    sequence.innerHTML = "";

    if (interpretedWords.length === 0) {
        sequence.innerHTML = "<p>No se encontraron palabras con influencia para analizar.</p>";
        return;
    }

    interpretedWords.forEach((item, index) => {
        const card = document.createElement("article");
        card.innerHTML = `
            <span class="word">${item.source}</span>
            <span class="observation">Relacionado con: ${item.observation}</span>
            <span class="state">${predictedStates[index]}</span>
        `;
        sequence.appendChild(card);
    });
}

function renderIgnoredWords(ignoredWords) {
    const notice = document.querySelector("#ignoredWords");
    if (ignoredWords.length === 0) {
        notice.classList.add("hidden");
        notice.textContent = "";
        return;
    }

    notice.classList.remove("hidden");
    notice.textContent = `Palabras sin influencia directa: ${ignoredWords.join(", ")}. Se ignoraron para evitar conflictos.`;
}

function renderStateSummary(stateDistribution, mainState, mainStateProbability) {
    const summary = document.querySelector("#messageSummary");
    const summaryText = document.querySelector("#summaryText");
    const stateBars = document.querySelector("#stateBars");

    if (!mainState) {
        summary.classList.add("hidden");
        return;
    }

    summary.classList.remove("hidden");
    summaryText.innerHTML = `El mensaje completo analizado indica un estado <strong>${mainState}</strong> con una probabilidad de <strong>${formatDecimal(mainStateProbability, 2)}</strong>.`;
    stateBars.innerHTML = "";

    Object.entries(stateDistribution).forEach(([state, probability]) => {
        const row = document.createElement("div");
        row.className = "bar-row";
        row.innerHTML = `
            <span>${state}</span>
            <meter min="0" max="1" value="${probability}"></meter>
            <strong>${formatDecimal(probability, 2)}</strong>
        `;
        stateBars.appendChild(row);
    });
}

function renderConductCard(profile) {
    const card = document.querySelector("#conductCard");
    const riskClass = profile.nivel_de_riesgo.toLowerCase();
    const json = JSON.stringify(profile, null, 2);

    card.innerHTML = `
        <div class="conduct-header">
            <div>
                <span class="section-label">Segmentacion conductual</span>
                <h3>${profile.perfil}</h3>
            </div>
            <span class="risk-badge risk-${riskClass}">Riesgo ${profile.nivel_de_riesgo}</span>
        </div>
        <p class="conduct-description">${profile.descripcion_conductual}</p>
        <div class="factor-grid">
            <article class="factor-card">
                <div class="factor-top">
                    <span>Empatia</span>
                    <strong>${profile.factores.empatia}/10</strong>
                </div>
                <meter min="1" max="10" value="${profile.factores.empatia}"></meter>
            </article>
            <article class="factor-card danger">
                <div class="factor-top">
                    <span>Hostilidad</span>
                    <strong>${profile.factores.hostilidad}/10</strong>
                </div>
                <meter min="1" max="10" value="${profile.factores.hostilidad}"></meter>
            </article>
            <article class="factor-card">
                <div class="factor-top">
                    <span>Altruismo</span>
                    <strong>${profile.factores.altruismo}/10</strong>
                </div>
                <meter min="1" max="10" value="${profile.factores.altruismo}"></meter>
            </article>
        </div>
        <details class="json-details">
            <summary>Ver datos tecnicos</summary>
            <pre class="json-output">${json}</pre>
        </details>
        <p class="disclaimer">Esta salida clasifica senales del texto, no diagnostica a la persona.</p>
    `;
}

function analyzePhrase(phrase) {
    const { interpreted, ignoredWords } = interpretPhrase(phrase);
    const observedSequence = interpreted.map((item) => item.observation);
    const viterbiResult = viterbi(observedSequence);
    const stateDistribution = stateProbabilities(observedSequence);
    const conductProfile = analyzeConduct(phrase, interpreted);

    let mainState = null;
    let mainStateProbability = 0;
    if (observedSequence.length > 0) {
        mainState = Object.keys(stateDistribution).reduce((winner, state) =>
            stateDistribution[state] > stateDistribution[winner] ? state : winner
        );
        mainStateProbability = stateDistribution[mainState];
    }

    renderIgnoredWords(ignoredWords);
    renderSequence(interpreted, viterbiResult.path);
    document.querySelector("#pathProbability").textContent =
        observedSequence.length > 0 ? `Probabilidad del camino: ${formatDecimal(viterbiResult.probability)}` : "";
    renderStateSummary(stateDistribution, mainState, mainStateProbability);
    renderConductCard(conductProfile);
}

document.querySelector("#analysisForm").addEventListener("submit", (event) => {
    event.preventDefault();
    analyzePhrase(document.querySelector("#phrase").value);
});

analyzePhrase(document.querySelector("#phrase").value);
