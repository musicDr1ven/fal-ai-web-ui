function parseJsonArray(value) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function serializeModel(row) {
  if (!row) return null;
  return {
    endpointId: row.endpoint_id,
    title: row.title,
    description: row.description,
    category: row.category,
    tasks: parseJsonArray(row.tasks),
    tags: parseJsonArray(row.tags),
    outputModalities: parseJsonArray(row.output_modalities),
    mediaType: row.media_type === 'video' ? 'video' : 'image',
    lab: row.lab,
    family: row.family,
    hosting: row.hosting,
    thumbnailUrl: row.thumbnail_url,
    modelUrl: row.model_url,
    licenseType: row.license_type,
    status: row.status,
    unavailable: Boolean(row.unavailable),
    selected: Boolean(row.is_selected),
    price: row.unit_price == null
      ? null
      : {
          unitPrice: row.unit_price,
          unit: row.price_unit,
          currency: row.currency,
        },
    pricingText: row.pricing_text,
    // Present only on queries that join output ratings; null means unrated.
    rating: row.rating_count
      ? { average: row.rating_average, count: row.rating_count }
      : null,
    updatedAt: row.updated_at,
  };
}

module.exports = { serializeModel };
