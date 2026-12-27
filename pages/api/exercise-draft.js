import clientPromise from '../../lib/mongodb';

// One draft per date AND slot, so an unfinished weights session and an
// unfinished cardio session on the same day don't overwrite each other.
// Drafts saved without a slot count as primary.
function draftFilter(date, slot) {
  return slot === 'primary'
    ? { date, $or: [{ sessionSlot: 'primary' }, { sessionSlot: { $exists: false } }] }
    : { date, sessionSlot: slot };
}

export default async function handler(req, res) {
  const client = await clientPromise;
  const db = client.db('productivity');
  const collection = db.collection('exercise_draft');

  if (req.method === 'GET') {
    const entries = await collection.find({}).toArray();
    return res.status(200).json(entries);
  }

  if (req.method === 'POST') {
    const body = req.body;
    const sessionSlot = body.sessionSlot || 'primary';
    await collection.deleteMany(draftFilter(body.date, sessionSlot));
    await collection.insertOne({ ...body, sessionSlot, savedAt: new Date().toISOString() });
    return res.status(201).json(body);
  }

  if (req.method === 'DELETE') {
    const { date, sessionSlot } = req.body;
    await collection.deleteMany(draftFilter(date, sessionSlot || 'primary'));
    return res.status(200).json({ deleted: true });
  }

  res.status(405).end();
}
