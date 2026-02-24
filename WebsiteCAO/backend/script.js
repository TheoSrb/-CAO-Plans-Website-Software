const express = require('express');
const sql = require('mssql');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());

const basePath = 'C:\\Users\\theosarbachfischer\\Desktop\\cao2016';
app.use('/files', express.static(path.join(basePath, 'publi_web')));
app.use('/files', express.static(path.join(basePath, 'plan_be')));

const config = {
    user: 'test_backend',
    password: 'Backend@123',
    server: 'localhost',
    port: 1433,
    database: 'IntraCAO',
    options: {
        trustServerCertificate: true,
        requestTimeout: 300000,
        connectionTimeout: 300000
    }
};

app.get('/search', async (req, res) => {
    const codeCAN = req.query.codeCAN || null;
    const descCAN = req.query.descCAN || null;
    const type = req.query.type || null;
    const allRevisions = req.query.allRevisions === 'true';

    try {
        let pool = await sql.connect(config);
        let query = 'SELECT ArticleCAN.CodeCAN, ArticleCAN.DescCAN, Fichier.Type, Fichier.Revision, Fichier.Lien, Fichier.CodeCAN_Enfant FROM ArticleCAN INNER JOIN Fichier ON ArticleCAN.CodeCAN = Fichier.CodeCAN WHERE 1=1';
        if (!allRevisions) query += ' AND Fichier.DernRev = 1';
       
        let request = pool.request();
        if (codeCAN) {
            query += ' AND ArticleCAN.CodeCAN LIKE @codeCAN';
            request.input('codeCAN', sql.VarChar, `%${codeCAN}%`);
        }
        if (descCAN) {
            query += ' AND ArticleCAN.DescCAN LIKE @descCAN';
            request.input('descCAN', sql.VarChar, `%${descCAN}%`);
        }
        if (type) {
            query += ' AND Fichier.Type = @type';
            request.input('type', sql.VarChar, type);
        }
       
        let result = await request.query(query);
        let rows = result.recordset;

        let allChildCodes = new Set();
        rows.forEach(row => {
            if (row.CodeCAN_Enfant) {
                row.CodeCAN_Enfant.split(',').forEach(c => allChildCodes.add(c.trim().replace(/[\[\]"]/g, '')));
            }
        });

        let childLinks = {};
        if (allChildCodes.size > 0) {
            const codesArray = Array.from(allChildCodes).map(c => `'${c.replace(/'/g, "''")}'`).join(',');
            const childResult = await pool.request().query(`SELECT Fichier.CodeCAN, Fichier.Lien, ArticleCAN.DescCAN FROM Fichier INNER JOIN ArticleCAN ON Fichier.CodeCAN = ArticleCAN.CodeCAN WHERE Fichier.CodeCAN IN (${codesArray}) AND DernRev = 1`);
            childResult.recordset.forEach(r => childLinks[r.CodeCAN] = { lien: r.Lien, desc: r.DescCAN });
        }

        rows.forEach(row => {
            row.EnfantsDetails = [];
            if (row.CodeCAN_Enfant) {
                const codes = row.CodeCAN_Enfant.split(',').map(c => c.trim().replace(/[\[\]"]/g, ''));
                row.EnfantsDetails = codes.map(c => ({ 
                    code: c, 
                    lien: childLinks[c]?.lien || null,
                    desc: childLinks[c]?.desc || null
                }));
            }
        });
       
        res.json(rows);
        await sql.close();
    } catch (err) {
        res.status(500).send('Erreur SQL');
    }
});

app.get('/compteurs', async (req, res) => {
    try {
        let pool = await sql.connect(config);
        let result = await pool.request().query('SELECT * FROM Compteurs');
        res.json(result.recordset[0]);
        await sql.close();
    } catch (err) {
        res.status(500).send('Erreur SQL');
    }
});

app.listen(3000, () => console.log('Server running on http://localhost:3000'));