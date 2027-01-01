// Applies the @nestjs/swagger CLI plugin (see nest-cli.json) under ts-jest.
const plugin = require("@nestjs/swagger/plugin");

module.exports.name = "nestjs-swagger-transformer";
module.exports.version = 1;
module.exports.factory = (compiler) =>
  plugin.before({ introspectComments: true }, compiler.program);
