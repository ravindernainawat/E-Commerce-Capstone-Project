/**
 * Generic Zod validation middleware.
 * Usage: validate(zodSchema)          — validates req.body
 *        validate(zodSchema, "query") — validates req.query
 */
function validate(schema, source = "body") {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const messages = result.error.issues
        .map(e => (e.path.length ? `${e.path.join(".")}: ${e.message}` : e.message))
        .join("; ");
      return res.status(400).json({ success: false, message: messages || "Validation failed" });
    }
    // Replace source data with validated (and stripped) output — prevents mass-assignment
    if (source === "body") req.body = result.data;
    next();
  };
}

module.exports = { validate };
