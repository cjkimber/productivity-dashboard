import clientPromise from '../../lib/mongodb';

// One standing rule per exercise (e.g. how to set the machine up). Kept apart
// from the session logs so it shows every time that exercise comes round.
export default async function handler(req, res) {
  const client = await clientPromise;
  const db = client.db('productivity');
  const col = db.collection('exercise_rules');

  if (req.method === 'GET') {
    const { bodyPart } = req.query;
    const docs = await col.find(bodyPart ? { bodyPart: String(bodyPart) } : {}).toArray();
    return res.json(docs);
  }

  const { bodyPart, exercise, rule, newExercise } = req.body || {};
  if (typeof bodyPart !== 'string' || !bodyPart || typeof exercise !== 'string' || !exercise) return res.status(400).json({ error: 'Missing fields' });

  if (req.method === 'POST') {
    const text = typeof rule === 'string' ? rule.trim() : '';
    if (!text) return res.status(400).json({ error: 'Missing rule' });
    await col.updateOne({ bodyPart, exercise }, { $set: { rule: text, updatedAt: new Date() } }, { upsert: true });
    return res.json({ bodyPart, exercise, rule: text });
  }

  // Keeps the rule attached when its exercise is renamed.
  if (req.method === 'PATCH') {
    if (typeof newExercise !== 'string' || !newExercise) return res.status(400).json({ error: 'Missing fields' });
    await col.updateOne({ bodyPart, exercise }, { $set: { exercise: newExercise } });
    return res.json({ updated: true });
  }

  if (req.method === 'DELETE') {
    await col.deleteMany({ bodyPart, exercise });
    return res.json({ deleted: true });
  }

  res.status(405).end();
}
