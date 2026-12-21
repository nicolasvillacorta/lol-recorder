// Traducciones para el proceso principal: usa el idioma de Ajustes ("auto" = el de Windows).
const { app } = require('electron');
const settings = require('./settings');
const { resolveLang, translate } = require('./i18n');

const lang = () => resolveLang(settings.load().language, app.getLocale());
const t = (key, vars) => translate(lang(), key, vars);

module.exports = { lang, t };
