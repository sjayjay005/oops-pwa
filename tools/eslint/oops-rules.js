// @ts-check

const maxInjectedServices = {
  meta: {
    type: 'suggestion',
    docs: { description: 'Limit how many services one class may inject.' },
    schema: [
      {
        type: 'object',
        properties: { max: { type: 'number' } },
        additionalProperties: false,
      },
    ],
    messages: {
      tooMany:
        '{{name}} injects {{count}} services (limit {{max}}). Group the related ones behind a facade in this feature’s services/ folder and inject that instead.',
    },
  },
  create(context) {
    const max = (context.options[0] && context.options[0].max) || 7;

    function injectedCount(body) {
      let count = 0;
      for (const el of body) {
        if (
          el.type === 'PropertyDefinition' &&
          el.value &&
          el.value.type === 'CallExpression' &&
          el.value.callee &&
          el.value.callee.type === 'Identifier' &&
          el.value.callee.name === 'inject'
        ) {
          count += 1;
          continue;
        }
        if (el.type === 'MethodDefinition' && el.kind === 'constructor' && el.value) {
          for (const p of el.value.params || []) {
            const decorated =
              p.type === 'TSParameterProperty' ||
              (Array.isArray(p.decorators) && p.decorators.length > 0);
            if (decorated) count += 1;
          }
        }
      }
      return count;
    }

    return {
      ClassBody(node) {
        const count = injectedCount(node.body);
        if (count <= max) return;
        const parent = node.parent;
        const name = parent && parent.id ? parent.id.name : 'This class';
        context.report({ node, messageId: 'tooMany', data: { name, count, max } });
      },
    };
  },
};

module.exports = {
  rules: { 'max-injected-services': maxInjectedServices },
};
