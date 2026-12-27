import clientPromise from '../../lib/mongodb';

// One document per day the foot massage was done: { date }
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export default async function handler(req, res) {
  const client = await clientPromise;
  const collection = client.db('productivity').collection('footwork');

  if (req.method === 'GET') {
    const results = await collection.find({}).sort({ date: 1 }).toArray();
    return res.status(200).json(results);
  }

  if (req.method !== 'POST' && req.method !== 'DELETE') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { date } = req.body || {};
  if (typeof date !== 'string' || !DATE_RE.test(date)) {
    return res.status(400).json({ error: 'Invalid date' });
  }
  if (req.method === 'POST') {
    await collection.updateOne({ date }, { $set: { date } }, { upsert: true });
  } else {
    await collection.deleteMany({ date });
  }
  return res.status(200).json({ success: true });
}
