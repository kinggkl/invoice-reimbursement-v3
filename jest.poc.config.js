/** POC 临时 jest 配置：补 @server/@shared 别名映射，其余继承项目默认 */
const base = require('./package.json').jest;
module.exports = {
  ...base,
  moduleNameMapper: {
    '^@server/(.*)$': '<rootDir>/server/$1',
    '^@shared/(.*)$': '<rootDir>/shared/$1',
  },
};
