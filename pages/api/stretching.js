import clientPromise from '../../lib/mongodb';

// One document per day: { date, upper, lower, upperSecs, lowerSecs }
// Secs are 0 when that half was logged without a time.
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function cleanSecs(value) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export default async function handler(req, res) {
  const client = await clientPromise;
  const collection = client.db('productivity').collection('stretching');

  if (req.method === 'GET') {
    const results = await collection.find({}).sort({ date: 1 }).toArray();
    return res.status(200).json(results);
  }

  if (req.method !== 'POST' && req.method !== 'DELETE') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { date, upper, lower, upperSecs, lowerSecs } = req.body || {};
  if (typeof date !== 'string' || !DATE_RE.test(date)) {
    return res.status(400).json({ error: 'Invalid date' });
  }
  if (req.method === 'DELETE') {
    await collection.deleteMany({ date });
    return res.status(200).json({ success: true });
  }
  if (!upper && !lower) {
    return res.status(400).json({ error: 'Choose upper body, lower body or both' });
  }
  const entry = {
    date,
    upper: !!upper,
    lower: !!lower,
    upperSecs: upper ? cleanSecs(upperSecs) : 0,
    lowerSecs: lower ? cleanSecs(lowerSecs) : 0,
  };
  await collection.updateOne({ date }, { $set: entry }, { upsert: true });
  return res.status(200).json({ success: true });
}
