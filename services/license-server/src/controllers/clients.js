const Client = require('../models/Client');
const License = require('../models/License');
const logger = require('../services/logger');

async function createClient(req, res) {
  try {
    const { name, contactEmail, company } = req.body;

    if (!name || !contactEmail || !company) {
      return res.status(400).json({ error: 'name, contactEmail, and company are required.' });
    }

    const client = new Client(req.body);
    await client.save();

    logger.info(`Client created: ${client.clientId} - ${client.name}`);
    return res.status(201).json(client);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Client with this ID already exists.' });
    }
    logger.error(`Create client error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

async function getClients(req, res) {
  try {
    const { search, paymentStatus, deploymentType, page = 1, limit = 50 } = req.query;

    const filter = { isActive: true };

    if (search) {
      const regex = new RegExp(search, 'i');
      filter.$or = [
        { name: regex },
        { company: regex },
        { contactEmail: regex },
        { clientId: regex },
      ];
    }

    if (paymentStatus) filter.paymentStatus = paymentStatus;
    if (deploymentType) filter.deploymentType = deploymentType;

    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);

    const [clients, total] = await Promise.all([
      Client.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit, 10))
        .lean(),
      Client.countDocuments(filter),
    ]);

    return res.json({ clients, total, page: parseInt(page, 10), limit: parseInt(limit, 10) });
  } catch (err) {
    logger.error(`Get clients error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

async function getClientById(req, res) {
  try {
    const client = await Client.findById(req.params.id).lean();

    if (!client) {
      return res.status(404).json({ error: 'Client not found.' });
    }

    const licenses = await License.find({ client: client._id })
      .sort({ createdAt: -1 })
      .lean();

    return res.json({ ...client, licenses });
  } catch (err) {
    logger.error(`Get client error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

async function updateClient(req, res) {
  try {
    const client = await Client.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    );

    if (!client) {
      return res.status(404).json({ error: 'Client not found.' });
    }

    logger.info(`Client updated: ${client.clientId}`);
    return res.json(client);
  } catch (err) {
    logger.error(`Update client error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

async function archiveClient(req, res) {
  try {
    const client = await Client.findByIdAndUpdate(
      req.params.id,
      { $set: { isActive: false } },
      { new: true }
    );

    if (!client) {
      return res.status(404).json({ error: 'Client not found.' });
    }

    logger.info(`Client archived: ${client.clientId}`);
    return res.json({ message: 'Client archived successfully.', client });
  } catch (err) {
    logger.error(`Archive client error: ${err.message}`);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

module.exports = { createClient, getClients, getClientById, updateClient, archiveClient };
