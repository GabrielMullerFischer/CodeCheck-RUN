const fs = require('fs');
const path = require('path');
const Exercise = require('../models/Exercise');
const ExerciseList = require('../models/ExerciseList');

const SISTEMA_AUTHOR_ID = 'codecheck_oficial';
const SISTEMA_AUTHOR_NAME = 'CodeCheck-RUN';

async function popularBanco() {
    try {
        const caminhoJson = path.resolve(__dirname, '../data/exerciciosPadrao.json');
        if (!fs.existsSync(caminhoJson)) return;

        const dadosPadrao = JSON.parse(fs.readFileSync(caminhoJson, 'utf-8'));
        const mapaExerciciosCriados = {};

        if (Array.isArray(dadosPadrao.exercicios)) {
            for (const exData of dadosPadrao.exercicios) {
                let exercicio = await Exercise.findOne({
                    title: exData.title,
                    authorId: SISTEMA_AUTHOR_ID
                });

                const testesFormatados = (exData.tests || []).map((t, idx) => ({
                    input: t.input,
                    output: t.output,
                    isVisible: t.isVisible !== undefined ? Boolean(t.isVisible) : (idx === 0)
                }));

                const exerciseMode = exData.exerciseMode || 'main_default';
                const templateCode = exData.templateCode || null;
                const functionSignature = exData.functionSignature || null;
                const floatPrecision = typeof exData.floatPrecision === 'number' ? exData.floatPrecision : 2;
                const folder = (typeof exData.folder === 'string' && exData.folder.trim())
                    ? exData.folder.trim().slice(0, 80)
                    : 'Outros';

                if (!exercicio) {
                    exercicio = await Exercise.create({
                        title: exData.title,
                        description: exData.description,
                        tests: testesFormatados,
                        timeLimit: exData.timeLimit || 5000,
                        folder,
                        exerciseMode,
                        templateCode,
                        functionSignature,
                        floatPrecision,
                        isPublic: true,
                        isArchived: false,
                        authorId: SISTEMA_AUTHOR_ID,
                        authorName: SISTEMA_AUTHOR_NAME
                    });
                } else {
                    exercicio.description = exData.description;
                    exercicio.tests = testesFormatados;
                    exercicio.timeLimit = exData.timeLimit || 5000;
                    exercicio.folder = folder;
                    exercicio.exerciseMode = exerciseMode;
                    exercicio.templateCode = templateCode;
                    exercicio.functionSignature = functionSignature;
                    exercicio.floatPrecision = floatPrecision;
                    exercicio.isPublic = true;
                    exercicio.isArchived = false;
                    await exercicio.save();
                }
                mapaExerciciosCriados[exData.title] = exercicio._id;
            }

            // Garante que qualquer exercício legado no banco tenha ao menos o primeiro teste marcado como visível
            await Exercise.updateMany(
                { "tests.0": { $exists: true }, "tests.isVisible": { $ne: true } },
                { $set: { "tests.0.isVisible": true } }
            );
        }

        if (Array.isArray(dadosPadrao.listas)) {
            const listasLegadas = await ExerciseList.find({ authorId: SISTEMA_AUTHOR_ID });
            for (const lLeg of listasLegadas) {
                const limpo = (lLeg.title || '').replace(/^\d+\s*-\s*/, '').trim();
                if (limpo && limpo !== lLeg.title) {
                    lLeg.title = limpo;
                    await lLeg.save();
                }
            }

            for (const listaData of dadosPadrao.listas) {
                const idsExercicios = (listaData.exercises || [])
                    .map(titulo => mapaExerciciosCriados[titulo])
                    .filter(id => Boolean(id));

                const description = typeof listaData.description === 'string'
                    ? listaData.description.trim()
                    : '';

                let lista = await ExerciseList.findOne({
                    title: listaData.title,
                    authorId: SISTEMA_AUTHOR_ID
                });

                if (!lista) {
                    await ExerciseList.create({
                        title: listaData.title,
                        description,
                        exercises: idsExercicios,
                        isPublic: true,
                        authorId: SISTEMA_AUTHOR_ID,
                        authorName: SISTEMA_AUTHOR_NAME
                    });
                } else {
                    lista.description = description;
                    lista.exercises = idsExercicios;
                    lista.isPublic = true;
                    lista.updatedAt = new Date();
                    await lista.save();
                }
            }
        }

        console.log(`Seeder: Sincronizados ${dadosPadrao.exercicios.length} exercícios e ${dadosPadrao.listas.length} listas padrão do exerciciosPadrao.json.`);
    } catch (err) {
        console.error('Erro no Seeder CodeCheck-RUN:', err.message);
    }
}

module.exports = { popularBanco, SISTEMA_AUTHOR_ID, SISTEMA_AUTHOR_NAME };