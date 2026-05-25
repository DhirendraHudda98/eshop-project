const NotificationPreference = require('../models/NotificationPreference');

/**
 * Get preferences for a user, creating defaults if they don't exist.
 */
const getOrCreatePreferences = async (userId) => {
  let prefs = await NotificationPreference.findOne({ userId });
  if (!prefs) {
    prefs = await NotificationPreference.create({ userId });
  }
  return prefs;
};

/**
 * Update preferences for a user (partial update supported).
 */
const updatePreferences = async (userId, updates) => {
  const prefs = await NotificationPreference.findOneAndUpdate(
    { userId },
    { $set: updates },
    { new: true, upsert: true, runValidators: true }
  );
  return prefs;
};

module.exports = { getOrCreatePreferences, updatePreferences };
