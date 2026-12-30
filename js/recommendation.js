// recommendation.js - Cálculo de idade, IMC, recomendação de nível e helpers puros
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.TreinoRecommendation = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const LEVEL_IDS = ["basico", "iniciante", "intermediario", "intermediario-avancado", "avancado"];
  const LEVEL_TITLES = ["Básico", "Iniciante", "Intermediário", "Intermediário-avançado", "Avançado"];

  const EXPERIENCE_OPTIONS = [
    { value: "nunca", label: "Nunca treinei musculação ou estou parado há mais de 1 ano", baseIndex: 0 },
    { value: "ate_6m", label: "Menos de 6 meses de musculação consistente", baseIndex: 1 },
    { value: "6_18m", label: "Entre 6 e 18 meses de musculação consistente", baseIndex: 2 },
    { value: "18_36m", label: "Entre 18 e 36 meses de musculação consistente", baseIndex: 3 },
    { value: "mais_3a", label: "Mais de 3 anos de musculação consistente", baseIndex: 4 }
  ];

  const PARQ_QUESTIONS = [
    "Algum médico já disse que você possui problema cardíaco ou pressão alta?",
    "Você sente dor no peito em repouso, nas atividades diárias ou ao praticar atividade física?",
    "Você perde o equilíbrio por tontura ou já perdeu a consciência nos últimos 12 meses?",
    "Já foi diagnosticado com alguma outra condição médica crônica (além de doença cardíaca ou pressão alta)?",
    "Atualmente toma algum medicamento prescrito para uma condição médica crônica?",
    "Você tem (ou teve nos últimos 12 meses) algum problema ósseo, articular ou de tecidos moles que possa piorar com atividade física?",
    "Algum médico já disse que você só deve praticar atividade física sob supervisão médica?"
  ];

  function computeAge(birthDateStr, refDate) {
    if (!birthDateStr) return null;
    const parts = String(birthDateStr).split("-").map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    const [y, m, d] = parts;
    const now = refDate instanceof Date ? refDate : new Date();
    let age = now.getFullYear() - y;
    const monthDiff = (now.getMonth() + 1) - m;
    if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < d)) age -= 1;
    return age >= 0 && age <= 130 ? age : null;
  }

  function computeIMC(pesoKg, alturaCm) {
    const peso = Number(pesoKg);
    const altura = Number(alturaCm);
    if (!peso || !altura || peso <= 0 || altura <= 0) return null;
    const alturaM = altura / 100;
    const value = Math.round((peso / (alturaM * alturaM)) * 10) / 10;
    let category = "Eutrofia (18,5–24,9)";
    if (value < 18.5) category = "Abaixo do peso (< 18,5)";
    else if (value < 25) category = "Eutrofia (18,5–24,9)";
    else if (value < 30) category = "Sobrepeso (25,0–29,9)";
    else if (value < 35) category = "Obesidade grau I (30,0–34,9)";
    else if (value < 40) category = "Obesidade grau II (35,0–39,9)";
    else category = "Obesidade grau III (≥ 40,0)";
    return { value, category };
  }

  function recommendLevel(profile, refDate) {
    const expOption = EXPERIENCE_OPTIONS.find((o) => o.value === (profile && profile.experiencia)) || EXPERIENCE_OPTIONS[0];
    const baseIndex = expOption.baseIndex;
    let levelIndex = baseIndex;

    const age = typeof (profile && profile.idade) === "number"
      ? profile.idade
      : computeAge(profile && profile.dataNascimento, refDate);
    const imc = (profile && profile.imc && typeof profile.imc.value === "number")
      ? profile.imc
      : computeIMC(profile && profile.peso, profile && profile.altura);

    const reasons = ["Base pela experiência (" + expOption.label.toLowerCase() + "): " + LEVEL_TITLES[baseIndex] + "."];
    const warnings = [];
    let supervised = false;
    let medicalClearance = false;
    let pregnantWarning = false;
    let noScale = false;

    const isPregnant = profile && profile.sexo === "feminino" && Boolean(profile.gestante);
    const parqAnswers = Array.isArray(profile && profile.parq) ? profile.parq : [];
    const hasParqYes = parqAnswers.some((v) => v === true || v === "sim");

    if (isPregnant) {
      levelIndex = 0;
      pregnantWarning = true;
      noScale = true;
      reasons.push("Gestação informada: a escala padrão de progressão não se aplica; início no Básico com adaptações.");
      warnings.push("Converse com seu obstetra antes de iniciar ou progredir. Evite deitar de barriga para cima por períodos prolongados, movimentos bruscos ou alto impacto e interrompa o treino diante de qualquer sinal de alerta (ACOG).");
    } else {
      if (age !== null) {
        if (age < 12) {
          if (levelIndex > 0) levelIndex = 0;
          supervised = true;
          reasons.push("Menor de 12 anos: limitado ao nível Básico com supervisão técnica constante (AAP).");
          warnings.push("Treino infantil deve priorizar técnica, coordenação e supervisão direta de um adulto capacitado.");
        } else if (age <= 14) {
          if (levelIndex > 1) {
            levelIndex = 1;
            reasons.push("Idade entre 12 e 14 anos: teto limitado ao nível Iniciante, priorizando técnica e controle.");
          }
          supervised = true;
        } else if (age <= 17) {
          if (levelIndex > 2) {
            levelIndex = 2;
            reasons.push("Idade entre 15 e 17 anos: teto limitado ao nível Intermediário.");
          }
        } else if (age >= 75) {
          const reduced = Math.max(0, levelIndex - 1);
          levelIndex = Math.min(reduced, 1);
          reasons.push("Idade de 75 anos ou mais: reduzido e limitado ao máximo de Iniciante para maior segurança articular e de equilíbrio.");
        } else if (age >= 60) {
          if (levelIndex > 0) {
            levelIndex = Math.max(0, levelIndex - 1);
            reasons.push("Idade de 60 anos ou mais: reduzido em 1 nível para adaptação gradual.");
          }
        }
      }

      if (imc && imc.value >= 35) {
        const imcStr = imc.value.toFixed(1).replace(".", ",");
        if (levelIndex > 0) {
          levelIndex = Math.max(0, levelIndex - 1);
          reasons.push("IMC de " + imcStr + " (≥ 35): reduzido em 1 nível para menor sobrecarga articular inicial.");
        } else {
          reasons.push("IMC de " + imcStr + " (≥ 35): mantido no Básico para adaptação articular segura.");
        }
      }

      if (hasParqYes) {
        levelIndex = 0;
        medicalClearance = true;
        reasons.push('Resposta "Sim" no questionário PAR-Q+: mantido no nível Básico até avaliação e liberação médica.');
        warnings.push("Como houve resposta positiva no PAR-Q+, consulte um médico ou profissional de saúde antes de intensificar o treino.");
      }
    }

    if (age !== null && age > 45 && baseIndex === 0 && !isPregnant) {
      warnings.push("Acima de 45 anos sem prática recente: se pretender evoluir para esforço vigoroso, vale uma avaliação médica prévia (PAR-Q+).");
    }

    return {
      levelIndex,
      levelId: LEVEL_IDS[levelIndex],
      levelTitle: LEVEL_TITLES[levelIndex],
      baseIndex,
      reasons,
      warnings,
      supervised,
      medicalClearance,
      pregnantWarning,
      noScale,
      age,
      imc
    };
  }

  function migrateProgressKeys(setsObj) {
    const result = {};
    let migrated = false;
    if (!setsObj || typeof setsObj !== "object") return { sets: result, migrated: false };
    Object.keys(setsObj).forEach((key) => {
      const val = Number(setsObj[key]) || 0;
      if (key.startsWith("calistenia:") || key.startsWith("academia:")) {
        result[key] = Math.max(result[key] || 0, val);
      } else {
        const prefixed = "calistenia:" + key;
        result[prefixed] = Math.max(result[prefixed] || 0, val);
        migrated = true;
      }
    });
    return { sets: result, migrated };
  }

  function extractStartSeconds(url) {
    if (!url) return 0;
    try {
      const u = new URL(url);
      const t = u.searchParams.get("t") || u.searchParams.get("start");
      if (!t) return 0;
      if (/^\d+s?$/i.test(t)) return parseInt(t, 10) || 0;
      let total = 0;
      const h = t.match(/(\d+)h/i);
      const m = t.match(/(\d+)m/i);
      const s = t.match(/(\d+)s/i);
      if (h) total += parseInt(h[1], 10) * 3600;
      if (m) total += parseInt(m[1], 10) * 60;
      if (s) total += parseInt(s[1], 10);
      return total;
    } catch (e) {
      const match = String(url).match(/[?&](?:t|start)=(\d+)/i);
      return match ? parseInt(match[1], 10) || 0 : 0;
    }
  }

  function slugifyExercise(name) {
    return String(name || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
  }

  return {
    LEVEL_IDS, LEVEL_TITLES, EXPERIENCE_OPTIONS, PARQ_QUESTIONS,
    computeAge, computeIMC, recommendLevel, migrateProgressKeys,
    extractStartSeconds, slugifyExercise
  };
});
