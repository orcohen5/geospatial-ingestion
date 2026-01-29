import { connect, type Channel } from "amqplib";
import { config } from "./config.js";

type AmqpConnection = {
  createChannel: () => Promise<Channel>;
  close: () => Promise<void>;
};

let connection: AmqpConnection | undefined;
let channel: Channel | undefined;

export async function getChannel(): Promise<Channel> {
  if (channel) return channel;
  const conn = (await connect(config.rabbitUrl)) as AmqpConnection;
  connection = conn;
  const ch = await connection.createChannel();
  channel = ch;
  await ch.assertQueue(config.queueName, { durable: true });
  return ch;
}

export async function closeQueue(): Promise<void> {
  if (channel) {
    await channel.close();
  }
  if (connection) {
    await connection.close();
  }
  channel = undefined;
  connection = undefined;
}
