const mongoose = require('mongoose');
const infraHealth = require('../services/infraHealthService');

let listenersRegistrados = false;

function registrarListenersMongo() {
    if (listenersRegistrados) return;
    listenersRegistrados = true;

    mongoose.connection.on('connected', () => {
        infraHealth.registrarSucessoServico('mongodb');
    });
    mongoose.connection.on('reconnected', () => {
        infraHealth.registrarSucessoServico('mongodb');
    });
    mongoose.connection.on('disconnected', () => {
        infraHealth.registrarFalhaServico('mongodb', 'mongoose.disconnected', new Error('Conexão com MongoDB perdida.'));
    });
    mongoose.connection.on('error', (err) => {
        infraHealth.registrarFalhaServico('mongodb', 'mongoose.error', err);
    });
}

const connectDB = async () => {
    registrarListenersMongo();
    try {
        await mongoose.connect(process.env.MONGO_DB_URI);
        infraHealth.registrarSucessoServico('mongodb');
    } catch (error) {
        infraHealth.registrarFalhaServico('mongodb', 'connectDB', error);
        process.exit(1);
    }
};

module.exports = { connectDB };