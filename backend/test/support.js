const { before, after } = require('node:test');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const schema = 'workhive_test_' + randomUUID().replaceAll('-', '');
process.env.DB_NAME = schema;
process.env.JWT_SECRET = randomUUID();
process.env.NODE_ENV = 'test';
const mail = [];
require('nodemailer').createTransport = () => ({
  verify: cb => cb(null, true),
  sendMail: async msg => mail.push(msg)
});
const jobs = [];
require('node-cron').schedule = (spec, fn) => jobs.push(fn);
const db = require('../db');
let server, connection;
function token(user_id = 1, role = 'admin', tenant_id = 1) {
  return jwt.sign({ user_id, tenant_id, role, email: 'u' + user_id + '@example.test' }, process.env.JWT_SECRET);
}

async function request(url, bearer, method = 'GET', body) {
  const headers = { 'Content-Type': 'application/json' };
  if (bearer) headers.Authorization = 'Bearer ' + bearer;
  const res = await fetch('http://127.0.0.1:' + server.address().port + '/api' + url,
    { method, headers, body: JSON.stringify(body) });
  return { status: res.status, ...await res.json() };
}

before(async () => {
  connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost', port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '',
    multipleStatements: true
  });
  await connection.query('CREATE DATABASE ' + schema + ' CHARACTER SET utf8mb4');
  await connection.query('USE ' + schema);
  const dir = path.join(__dirname, '../../database');
  await connection.query('SET FOREIGN_KEY_CHECKS=0');
  for (const f of fs.readdirSync(dir).filter(f => /^saas_pm_.*\.sql$/.test(f))) {
    const source = fs.readFileSync(path.join(dir, f), 'utf8');
    if (f.endsWith('_triggers.sql')) continue;
    const ddl = source.match(/CREATE TABLE [\s\S]*?ENGINE=.*?;/)[0];
    await connection.query(ddl.replace(/AUTO_INCREMENT=\d+/, ''));
  }
  await connection.query('SET FOREIGN_KEY_CHECKS=1');
  const triggers = fs.readFileSync(path.join(dir,'saas_pm_triggers.sql'),'utf8');
  for (const sql of triggers.split('DELIMITER $$')[1].split('DELIMITER ;')[0].split('$$')) {
    if (sql.trim()) await connection.query(sql);
  }
  await connection.query("INSERT INTO roles VALUES (1,'admin','[]'),(2,'manager','[]'),(3,'employee','[]')");
  await connection.query("INSERT INTO tenants (name) VALUES ('A'),('B')");
  const hash = await bcrypt.hash('Fixture123!', 4);
  for (let i = 1; i <= 6; i++) {
    await db.query(`INSERT INTO users (tenant_id,role_id,first_name,last_name,email,password_hash)
      VALUES (?,?,'Test','User',?,?)`, [i <= 3 ? 1 : 2, (i-1)%3+1, 'u'+i+'@example.test',hash]);
  }
  await db.query("INSERT INTO teams (tenant_id,team_name,manager_id) VALUES (1,'A',2),(2,'B',5)");
  await db.query("INSERT INTO team_members VALUES (1,3,NOW()),(2,6,NOW())");
  await db.query("INSERT INTO projects (tenant_id,name,team_id) VALUES (1,'A',1),(2,'B',2)");
  server = require('../server').listen(0,'127.0.0.1');
  await once(server, 'listening');
});

after(async () => {
  if (server) server.close();
  await db.end();
  if (connection) {
    await connection.query('DROP DATABASE IF EXISTS ' + schema);
    await connection.end();
  }
});
module.exports = { schema, db, token, request, mail, jobs };
