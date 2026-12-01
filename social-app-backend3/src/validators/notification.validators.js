const { z } = require('zod');
const { objectId, pagination } = require('./common');

exports.list = pagination.extend({
  unread: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
});
exports.idParam = z.object({ id: objectId });
