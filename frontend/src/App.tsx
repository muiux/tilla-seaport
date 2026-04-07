import { ApolloClient, InMemoryCache, ApolloProvider, useQuery } from "@apollo/client";
import { GET_SEAPORTS } from "./graphql";

const client = new ApolloClient({
  uri: import.meta.env.VITE_GRAPHQL_URL || "http://localhost:3000/graphql",
  cache: new InMemoryCache(),
});

function Seaports() {
  const { data, loading } = useQuery(GET_SEAPORTS);

  if (loading) return <p>Loading...</p>;

  return (
    <table>
      <thead>
        <tr>
          <th>Name</th>
          <th>Locode</th>
          <th>Country</th>
        </tr>
      </thead>
      <tbody>
        {data.seaports.map((p: any) => (
          <tr key={p.id}>
            <td>{p.portName}</td>
            <td>{p.locode}</td>
            <td>{p.countryIso}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function App() {
  return (
    <ApolloProvider client={client}>
      <Seaports />
    </ApolloProvider>
  );
}