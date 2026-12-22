"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateToken = exports.getJwtSecret = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const DEV_ONLY_SECRET = 'afterbrakes-local-dev-secret-do-not-use-in-prod';
const getJwtSecret = () => {
    const envSecret = (process.env.JWT_SECRET || '').trim();
    if (envSecret)
        return envSecret;
    if (process.env.NODE_ENV === 'production') {
        throw new Error('JWT_SECRET environment variable must be set in production.');
    }
    return DEV_ONLY_SECRET;
};
exports.getJwtSecret = getJwtSecret;
const generateToken = (userId, email) => {
    return jsonwebtoken_1.default.sign({ id: userId, email }, (0, exports.getJwtSecret)(), { expiresIn: '30d' });
};
exports.generateToken = generateToken;
